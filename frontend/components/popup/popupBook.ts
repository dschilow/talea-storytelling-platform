/**
 * The pop-up book on the start page, in three.js.
 *
 * Every picture stands on a real V-fold: two halves glued to the two pages along
 * lines that meet in the gutter. The fold line follows from the angle between
 * the pages, so turning a page folds one scene flat and pulls the next one up,
 * exactly like in a printed pop-up book. Nothing is keyframed except the page.
 */
import {
  AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, ExtrudeGeometry, Float32BufferAttribute,
  Group, HemisphereLight, Material, Matrix4, Mesh, MeshStandardMaterial, NeutralToneMapping, OrthographicCamera, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, Raycaster, RepeatWrapping, Scene, ShaderMaterial, Shape, SpotLight, SRGBColorSpace,
  Texture, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, LinearFilter, LinearMipmapLinearFilter,
} from 'three';

import { archCard, cutFigure, type Cutout, loadImage } from './cutout';
import { drawBack, drawFront, drawPage, mix, sheet, WORLDS, type WorldName } from './paperArt';

export interface PopupFigure {
  id: string;
  /** A picture on plain paper; it is cut out here. */
  imageUrl?: string;
  /** Or a figure that is already cut, drawn when it is needed. Its id has to change with its looks. */
  draw?: () => Promise<HTMLCanvasElement>;
  /** Where it stands: across, towards the reader, how tall, how far it is turned. */
  place?: [x: number, z: number, height: number, turn: number];
}
/** Where the camera stands for one double page, as a difference from its usual place. */
export interface PopupShot { turn?: number; tilt?: number; near?: number }
export interface PopupSpread {
  key: string;
  world: WorldName;
  title: string;
  text?: string;
  imageUrl?: string;
  /** Or a picture that is drawn when the page is built. */
  drawPicture?: () => Promise<HTMLCanvasElement>;
  /** Up to three paper figures; the first one is the child. */
  figures: PopupFigure[];
  /** No picture in the middle: the figures have the stage to themselves. */
  open?: boolean;
  /** Large print over both pages, for a book that is only looked at in passing. */
  large?: boolean;
  shot?: PopupShot;
}

export interface PopupLight {
  /** Colour of the table and of everything around the book. */
  ground: string;
  sun: string;
  sunPower: number;
  sky: string;
  skyPower: number;
  position: [number, number, number];
  /** 1 = window with leaves in front of it, 0 = the round pool of a lamp. */
  window: number;
  /** How much light is left where the window casts its shade, and its colour. */
  shade: number;
  shadeTint: string;
}

export interface PopupFrame { x: number; y: number; width: number; height: number }

export interface PopupOptions {
  cloth: string;
  light: PopupLight;
  reducedMotion: boolean;
  spreads: PopupSpread[];
  owner: string;
  belongsTo: string;
  /** Skip the opening cover, e.g. on the second visit of a session. */
  startOpen: boolean;
  /**
   * The pages follow `drive()` instead of turning by themselves: -1 is the
   * closed book, 0 the first double page, 0.5 a leaf in the air, and one past
   * the last page the book is closed again.
   */
  driven?: boolean;
  /** Called with every step of a driven book. */
  onAt?: (at: number) => void;
  /** Never lower the resolution on a slow machine (screenshots). */
  steadyQuality?: boolean;
  onIndex: (index: number) => void;
  onOpen: () => void;
  onFirstFrame: () => void;
  /** The browser took the graphics context away; the caller shows the flat book. */
  onLost: () => void;
}

const PW = 1.16; // page width
const PD = 1.5; // page depth
const STACK = 0.085; // paper on either side
const BOARD = 0.026; // cover board
const TOP = STACK + BOARD; // height of the open pages, and the hinge of the spine
const FOV = 27;

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const ease = (t: number) => { const x = clamp(t); return x * x * x * (x * (x * 6 - 15) + 10); };
const easeOut = (t: number) => 1 - (1 - clamp(t)) ** 3;

/** Where the child and up to two others stand beside the picture. */
const PLACES: Array<[number, number, number, number]> = [[-0.72, 0.16, 0.74, 0.16], [0.73, 0.12, 0.64, -0.18], [0.42, 0.3, 0.46, -0.08]];

/** The surface of the open pages: flat, and dipping into the gutter. */
const pageDip = (x: number) => 0.05 * Math.exp(-x * 11);

function canvasTexture(canvas: HTMLCanvasElement, anisotropy: number): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.minFilter = LinearMipmapLinearFilter;
  return texture;
}

/** Follows its target like a sheet of card: quick, with one small swing past it. */
class Spring {
  value: number;
  speed = 0;
  constructor(value: number, private readonly stiffness = 120, private readonly damping = 13) { this.value = value; }
  step(target: number, dt: number): boolean {
    // Small steps: a slow device must not make the card swing harder.
    const steps = Math.max(1, Math.ceil(dt * 120));
    for (let step = 0; step < steps; step += 1) {
      this.speed += ((this.stiffness * (target - this.value) - this.damping * this.speed) * dt) / steps;
      this.value += (this.speed * dt) / steps;
    }
    const resting = Math.abs(target - this.value) < 0.0006 && Math.abs(this.speed) < 0.003;
    if (resting) { this.value = target; this.speed = 0; }
    return !resting;
  }
}

/** One V-fold across the gutter: two halves, glued to the left and right page. */
class Fold {
  readonly halves: [Mesh, Mesh];
  readonly spring: Spring;
  private readonly matrix = new Matrix4();
  private readonly dir = new Vector3();
  private readonly crease = new Vector3();
  private readonly across = new Vector3();
  private readonly at = new Vector3();

  constructor(
    texture: Texture, private readonly halfWidth: number, private readonly height: number,
    private readonly z: number, private readonly angle: number, private readonly lift: number, stiffness: number,
  ) {
    this.spring = new Spring(0, stiffness, 11 + stiffness * 0.02);
    const material = new MeshStandardMaterial({ map: texture, alphaTest: 0.5, roughness: 0.94, side: DoubleSide, alphaToCoverage: true });
    this.halves = [this.half(0.5, 1, material), this.half(0.5, 0, material)];
  }

  private half(from: number, to: number, material: Material): Mesh {
    const geometry = new PlaneGeometry(1, 1);
    geometry.translate(0.5, 0.5, 0);
    const uv = geometry.getAttribute('uv') as BufferAttribute;
    for (let index = 0; index < uv.count; index += 1) uv.setX(index, from + (to - from) * uv.getX(index));
    const mesh = new Mesh(geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }

  /** `right` and `left` are the angles of the two pages (0 = lying to the right, π = lying to the left). */
  update(right: number, left: number, dt: number, instant: boolean): boolean {
    const target = (left - right) / 2;
    let moving = false;
    if (instant) { this.spring.value = target; this.spring.speed = 0; } else moving = this.spring.step(target, dt);
    // Glued to the pages: a fold can lag behind them, but only swing past them once the book lies flat.
    const flat = clamp((target / (Math.PI / 2) - 0.97) / 0.03);
    const half = clamp(Math.min(this.spring.value, target + flat * 0.09), 0.001, Math.PI * 0.54);
    const grown = 0.6 + 0.4 * ease(half / (Math.PI / 2));
    const middle = (left + right) / 2;
    const s = Math.sin(this.angle);
    const k = -Math.cos(this.angle);
    const bx = Math.cos(middle);
    const by = Math.sin(middle);
    // The fold line stands at right angles to both glue lines.
    this.crease.set(-k * bx, -k * by, s * Math.cos(half)).normalize();
    this.halves.forEach((mesh, index) => {
      const turn = index === 0 ? middle - half : middle + half;
      this.dir.set(s * Math.cos(turn), s * Math.sin(turn), k);
      this.across.crossVectors(this.dir, this.crease);
      if (index === 1) this.across.negate();
      this.at.set(bx * this.lift, TOP + by * this.lift, this.z);
      this.matrix.makeBasis(this.dir.clone().multiplyScalar(this.halfWidth * (0.86 + 0.14 * grown)), this.crease.clone().multiplyScalar(this.height * grown), this.across);
      this.matrix.setPosition(this.at);
      mesh.matrix.copy(this.matrix);
      mesh.matrixWorldNeedsUpdate = true;
    });
    return moving;
  }

  dispose() {
    this.halves.forEach((mesh) => mesh.geometry.dispose());
    const material = this.halves[0].material as MeshStandardMaterial;
    material.map?.dispose();
    material.dispose();
  }
}

/** A paper figure on one page. It lies down on its back when the page closes. */
class Standee {
  id = '';
  readonly group = new Group();
  readonly body: Mesh;
  readonly spring = new Spring(0, 95, 9.5);
  hop = 0;
  private readonly matrix = new Matrix4();
  private readonly up = new Vector3();
  private readonly along = new Vector3();
  private readonly normal = new Vector3();

  constructor(cut: Cutout, texture: Texture, private readonly x: number, private readonly z: number, readonly height: number, private readonly turn: number) {
    const width = (height * cut.width) / cut.height;
    const geometry = new PlaneGeometry(width, height);
    geometry.translate(0, height / 2, 0);
    const front = new MeshStandardMaterial({ map: texture, alphaTest: 0.5, roughness: 0.92, side: DoubleSide, alphaToCoverage: true });
    const back = new MeshStandardMaterial({ map: texture, alphaTest: 0.5, roughness: 0.95, color: '#c9b79c', side: DoubleSide, alphaToCoverage: true });
    this.body = new Mesh(geometry, front);
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    // The cut edge of the card: the same outline a little behind.
    const edge = new Mesh(geometry, back);
    edge.position.set(0.006, -0.001, -0.009);
    this.group.add(this.body, edge);
    this.group.matrixAutoUpdate = false;
  }

  update(right: number, left: number, dt: number, instant: boolean, time: number): boolean {
    const open = clamp((left - right) / Math.PI);
    const target = (Math.PI / 2) * ease((open - 0.35) / 0.62);
    let moving = false;
    if (instant) { this.spring.value = target; this.spring.speed = 0; } else moving = this.spring.step(target, dt);
    if (this.hop > 0) { this.hop = Math.max(0, this.hop - dt / 0.62); moving = true; }
    const page = this.x >= 0 ? right : left;
    this.along.set(Math.cos(page), Math.sin(page), 0);
    this.normal.set(-Math.sin(page), Math.cos(page), 0);
    if (this.x < 0) this.normal.negate();
    const reach = Math.abs(this.x);
    const flat = clamp((open - 0.97) / 0.03);
    const angle = Math.min(this.spring.value, target + flat * 0.16);
    const jump = Math.sin((1 - this.hop) * Math.PI) * (this.hop > 0 ? 0.14 : 0);
    const wag = this.hop > 0 ? Math.sin((1 - this.hop) * Math.PI * 3) * 0.12 * this.hop : 0;
    const lean = Math.sin(time * 0.9 + this.x * 4) * 0.006;
    this.up.copy(this.normal).multiplyScalar(Math.sin(angle)).add(new Vector3(0, 0, -Math.cos(angle)));
    // Always read from the left to the right, on either page.
    const sideways = this.along.clone().multiplyScalar(this.x >= 0 ? 1 : -1);
    const toward = new Vector3().crossVectors(sideways, this.up).normalize();
    this.matrix.makeBasis(sideways, this.up, toward);
    this.matrix.multiply(new Matrix4().makeRotationY(this.turn));
    this.matrix.multiply(new Matrix4().makeRotationZ(wag + lean));
    this.matrix.setPosition(
      this.along.x * reach + this.normal.x * (jump + 0.004),
      TOP + this.along.y * reach + this.normal.y * (jump + 0.004),
      this.z,
    );
    this.group.matrix.copy(this.matrix);
    this.group.matrixWorldNeedsUpdate = true;
    return moving;
  }

  dispose() {
    this.body.geometry.dispose();
    this.group.children.forEach((child) => ((child as Mesh).material as Material).dispose());
  }
}

interface Built {
  root: Group;
  folds: Fold[];
  figures: Standee[];
  picture: Fold | null;
  left: CanvasTexture;
  right: CanvasTexture;
}

export class PopupBook {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
  private readonly sun: SpotLight;
  private readonly cookie: WebGLRenderTarget;
  private readonly cookieScene = new Scene();
  private readonly cookieCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly cookieMaterial: ShaderMaterial;
  private readonly raycaster = new Raycaster();
  private readonly built = new Map<number, Built>();
  private readonly cuts = new Map<string, Promise<{ cut: Cutout; texture: Texture } | null>>();
  private readonly leftSlab = new Group();
  private readonly spine: Mesh;
  private readonly leftPage: Mesh;
  private readonly rightPage: Mesh;
  private readonly leaf = new Group();
  private readonly leafFront: Mesh;
  private readonly leafBack: Mesh;
  private readonly book = new Group();
  private readonly anisotropy: number;

  private index = 0;
  private turning: { from: number; to: number; angle: number; goal: number; speed: number; held: boolean } | null = null;
  /** Pages asked for while the book was busy: nothing a child taps gets lost. */
  private wish = 0;
  private cover = { angle: 0, start: 0 };
  private opened = false;
  private pointer = new Vector2();
  private look = new Vector2();
  private dive: { start: number; done: () => void } | null = null;
  private width = 1;
  private height = 1;
  private shift = new Vector2();
  private scrolled = 0;
  private distance = 8;
  private time = 0;
  private last = 0;
  private frame = 0;
  private visible = true;
  private alive = true;
  private firstFrame = false;
  private settle = 0;
  private quality = 1;
  private pace = 16;
  private paced = 0;
  private sinceDraw = 0;
  /** A driven book: where it is, where it should be, and how fast the leaf moves. */
  private at = -1;
  private goal = -1;
  private flow = 0;
  private restedFor = 0;
  private readonly lights: { ground: Mesh; sky: HemisphereLight; even: DirectionalLight; room: DirectionalLight };
  private print: { ctx: CanvasRenderingContext2D; texture: CanvasTexture } | null = null;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly options: PopupOptions) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const { light } = options;
    this.scene.background = new Color();
    const ground = new Mesh(new PlaneGeometry(40, 40), new MeshStandardMaterial({ roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const sky = new HemisphereLight();
    this.scene.add(sky, new AmbientLight('#ffffff', 0.12));
    // Two parts of one sun: an even share that reaches everywhere, and the share that falls through the window.
    const even = new DirectionalLight();
    // The room behind the reader: it reaches what stands upright and hardly touches the table.
    const room = new DirectionalLight('#ffffff', 1.15);
    room.position.set(-0.6, 1.1, 6);
    this.scene.add(even, room);
    this.lights = { ground, sky, even, room };
    this.sun = new SpotLight('#ffffff', 1, 0, 0.62, 0.35, 0);
    this.sun.target.position.set(0.1, 0.2, 0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1.5;
    this.sun.shadow.camera.far = 22;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.012;
    this.sun.shadow.radius = 5;
    this.scene.add(this.sun, this.sun.target);

    this.cookie = new WebGLRenderTarget(384, 384, { minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    this.cookieMaterial = this.makeCookie();
    this.cookieScene.add(new Mesh(new PlaneGeometry(2, 2), this.cookieMaterial));
    this.sun.map = this.cookie.texture;
    this.setLight(light);

    // The bound book.
    const cloth = this.cloth(options.cloth);
    const rightBoard = new Mesh(this.board(), cloth);
    rightBoard.castShadow = rightBoard.receiveShadow = true;
    const rightStack = this.stack(1);
    this.book.add(rightBoard, rightStack);

    const leftBoard = new Mesh(this.board(), cloth);
    leftBoard.scale.x = -1;
    leftBoard.castShadow = leftBoard.receiveShadow = true;
    const leftStack = this.stack(-1);
    this.leftSlab.add(leftBoard, leftStack, this.coverPrint());
    // Turned about the hinge: children live in the frame of the opened book, hinge at the origin.
    this.leftSlab.children.forEach((child) => { child.position.y -= TOP; });
    this.leftSlab.position.y = TOP;
    this.book.add(this.leftSlab);

    this.spine = new Mesh(new BoxGeometry(1, 0.02, PD + 0.09), cloth);
    this.spine.castShadow = true;
    this.book.add(this.spine);

    this.rightPage = this.pageTop(1);
    this.leftPage = this.pageTop(-1);
    this.leftPage.position.y -= TOP;
    this.book.add(this.rightPage);
    this.leftSlab.add(this.leftPage);

    this.leafFront = this.leafSide(false);
    this.leafBack = this.leafSide(true);
    this.leaf.add(this.leafFront, this.leafBack);
    this.leaf.visible = false;
    this.book.add(this.leaf, this.ribbon());
    this.scene.add(this.book);

    this.build(0);
    this.showStatic(0, 0);
    this.opened = !options.driven && (options.startOpen || options.reducedMotion);
    this.cover.angle = this.opened ? Math.PI : 0;
    canvas.addEventListener('webglcontextlost', this.lost);
    this.schedule();
  }

  /* ── Parts of the book ──────────────────────────────────────────────────── */

  private cloth(color: string): MeshStandardMaterial {
    const { canvas, ctx } = sheet(512, 512);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 512, 512);
    const bump = sheet(512, 512);
    for (let y = 0; y < 512; y += 4) for (let x = 0; x < 512; x += 4) {
      const over = ((x + y) / 4) % 2 === 0;
      const v = 0.5 + (over ? 0.24 : -0.24) + (Math.random() - 0.5) * 0.3;
      bump.ctx.fillStyle = `rgb(${v * 255},${v * 255},${v * 255})`;
      bump.ctx.fillRect(x, y, over ? 4 : 3, over ? 3 : 4);
      ctx.fillStyle = v > 0.5 ? `rgba(255,255,255,${(v - 0.5) * 0.2})` : `rgba(0,0,0,${(0.5 - v) * 0.36})`;
      ctx.fillRect(x, y, 4, 4);
    }
    const map = canvasTexture(canvas, this.anisotropy);
    const bumpMap = new CanvasTexture(bump.canvas);
    for (const texture of [map, bumpMap]) { texture.wrapS = texture.wrapT = RepeatWrapping; texture.repeat.set(1.6, 1.6); }
    return new MeshStandardMaterial({ map, bumpMap, bumpScale: 0.6, roughness: 0.82, side: DoubleSide });
  }

  private board(): BufferGeometry {
    const w = PW + 0.045;
    const d = PD / 2 + 0.045;
    const r = 0.035;
    const shape = new Shape();
    shape.moveTo(0.012, -d);
    shape.lineTo(w - r, -d);
    shape.quadraticCurveTo(w, -d, w, -d + r);
    shape.lineTo(w, d - r);
    shape.quadraticCurveTo(w, d, w - r, d);
    shape.lineTo(0.012, d);
    shape.closePath();
    const bevel = 0.007;
    const geometry = new ExtrudeGeometry(shape, { depth: BOARD - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6 });
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, bevel, 0);
    return geometry;
  }

  private stack(side: 1 | -1): Mesh {
    const shape = new Shape();
    shape.moveTo(0, 0);
    shape.lineTo(PW + 0.012, 0);
    shape.lineTo(PW, STACK);
    for (let step = 0; step <= 18; step += 1) {
      const x = PW * (1 - step / 18) ** 1.6;
      shape.lineTo(x, STACK - pageDip(x));
    }
    shape.closePath();
    const geometry = new ExtrudeGeometry(shape, { depth: PD, bevelEnabled: false });
    geometry.translate(0, BOARD, -PD / 2);
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv') as BufferAttribute;
    for (let index = 0; index < uv.count; index += 1) uv.setXY(index, (position.getX(index) + position.getZ(index)) * 0.8, (position.getY(index) - BOARD) / STACK);
    if (side < 0) geometry.scale(-1, 1, 1);
    const { canvas, ctx } = sheet(256, 128);
    ctx.fillStyle = '#f7ecd8';
    ctx.fillRect(0, 0, 256, 128);
    for (let y = 0; y < 128; y += 3) {
      ctx.fillStyle = `rgba(120, 88, 60, ${0.16 + Math.random() * 0.24})`;
      ctx.fillRect(0, y, 256, 1.2);
    }
    const map = canvasTexture(canvas, this.anisotropy);
    map.wrapS = RepeatWrapping;
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ map, roughness: 0.95, side: DoubleSide }));
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  private pageTop(side: 1 | -1): Mesh {
    const geometry = new PlaneGeometry(PW, PD, 36, 1);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(side * (PW / 2), 0, 0);
    const position = geometry.getAttribute('position');
    for (let index = 0; index < position.count; index += 1) position.setY(index, TOP - pageDip(Math.abs(position.getX(index))) + 0.0015);
    geometry.computeVertexNormals();
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ roughness: 0.96 }));
    mesh.receiveShadow = true;
    return mesh;
  }

  private leafSide(back: boolean): Mesh {
    const geometry = new PlaneGeometry(PW, PD, 20, 1);
    if (back) {
      const uv = geometry.getAttribute('uv') as BufferAttribute;
      for (let index = 0; index < uv.count; index += 1) uv.setX(index, 1 - uv.getX(index));
      geometry.setIndex([...(geometry.getIndex()!.array as Uint16Array)].reverse());
    }
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ roughness: 0.96 }));
    mesh.castShadow = !back;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }

  /** The leaf bows a little against the direction it is moved in. */
  private bendLeaf(angle: number, bow: number) {
    for (const [mesh, offset] of [[this.leafFront, 0.0025], [this.leafBack, -0.0025]] as const) {
      const position = mesh.geometry.getAttribute('position') as BufferAttribute;
      const columns = 21;
      let x = 0;
      let y = 0;
      for (let column = 0; column < columns; column += 1) {
        const s = column / (columns - 1);
        const here = angle + bow * (s - 0.18);
        if (column > 0) { x += (Math.cos(here) * PW) / (columns - 1); y += (Math.sin(here) * PW) / (columns - 1); }
        const nx = -Math.sin(here) * offset;
        const ny = Math.cos(here) * offset;
        position.setXYZ(column, x + nx, TOP + y + ny + 0.003, -PD / 2);
        position.setXYZ(column + columns, x + nx, TOP + y + ny + 0.003, PD / 2);
      }
      position.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
  }

  private ribbon(): Mesh {
    const width = 0.05;
    const x = 0.2;
    const path: Array<[number, number, number]> = [];
    for (let step = 0; step <= 10; step += 1) path.push([x + Math.sin(step * 0.5) * 0.012, TOP + 0.006, 0.05 + (step / 10) * (PD / 2 - 0.05)]);
    path.push([x + 0.004, TOP - 0.008, PD / 2 + 0.022], [x + 0.01, TOP * 0.55, PD / 2 + 0.05], [x + 0.02, 0.022, PD / 2 + 0.085], [x + 0.035, 0.008, PD / 2 + 0.15], [x + 0.06, 0.007, PD / 2 + 0.25], [x + 0.075, 0.008, PD / 2 + 0.34]);
    const vertices: number[] = [];
    const indices: number[] = [];
    path.forEach(([px, py, pz], index) => {
      vertices.push(px - width / 2, py, pz, px + width / 2, py, pz);
      if (index > 0) { const at = index * 2; indices.push(at - 2, at, at - 1, at - 1, at, at + 1); }
    });
    // Swallow tail.
    const [tx, ty, tz] = path[path.length - 1];
    const tail = vertices.length / 3;
    vertices.push(tx - width / 2, ty, tz + 0.05, tx + width / 2, ty, tz + 0.05);
    indices.push(tail - 2, tail, tail - 1);
    indices.push(tail - 1, tail - 2, tail + 1);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const color = this.options.cloth === '#b34a2d' ? '#1d5363' : '#b8432a';
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.5, side: DoubleSide }));
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  /** Foil on the closed cover: a frame, a star and whose book it is. */
  private coverPrint(): Mesh {
    const W = 900;
    const H = Math.round((W * PD) / PW);
    const { canvas, ctx } = sheet(W, H);
    this.stamp(ctx, W, H);
    const texture = canvasTexture(canvas, this.anisotropy);
    this.print = { ctx, texture };
    // Printed on the outside of the left board: readable when the book is closed.
    const geometry = new BufferGeometry();
    const [near, far, x] = [PD / 2, -PD / 2, -PW - 0.02];
    geometry.setAttribute('position', new Float32BufferAttribute([-0.02, -0.003, near, x, -0.003, near, -0.02, -0.003, far, x, -0.003, far], 3));
    geometry.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    geometry.setAttribute('normal', new Float32BufferAttribute([0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0], 3));
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    return new Mesh(geometry, new MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.42, polygonOffset: true, polygonOffsetFactor: -2 }));
  }

  private stamp(ctx: CanvasRenderingContext2D, W: number, H: number) {
    ctx.clearRect(0, 0, W, H);
    const foil = ctx.createLinearGradient(0, 0, W, H);
    foil.addColorStop(0, '#f9e6b4'); foil.addColorStop(0.45, '#e0b45c'); foil.addColorStop(0.6, '#fff0c8'); foil.addColorStop(1, '#d6a54b');
    ctx.strokeStyle = foil;
    ctx.fillStyle = foil;
    ctx.lineWidth = 6;
    ctx.strokeRect(62, 62, W - 124, H - 124);
    ctx.lineWidth = 2.5;
    ctx.strokeRect(80, 80, W - 160, H - 160);
    ctx.textAlign = 'center';
    ctx.font = '400 44px "Young Serif", Georgia, serif';
    ctx.fillText(this.options.belongsTo, W / 2, H * 0.4);
    const name = this.options.owner;
    let size = 190;
    do { size -= 8; ctx.font = `300 ${size}px "Playwrite DE Grund", "Young Serif", cursive`; } while (ctx.measureText(name).width > W - 240 && size > 60);
    ctx.fillText(name, W / 2, H * 0.4 + size * 1.25);
    for (let index = 0; index < 3; index += 1) {
      const cx = W / 2 + (index - 1) * 92;
      const r = index === 1 ? 34 : 20;
      ctx.beginPath();
      for (let p = 0; p < 10; p += 1) { const a = -Math.PI / 2 + (p * Math.PI) / 5; const rr = p % 2 ? r * 0.45 : r; ctx.lineTo(cx + Math.cos(a) * rr, H * 0.78 + Math.sin(a) * rr); }
      ctx.closePath();
      ctx.fill();
    }
  }

  /** Stamps another name into the cover. */
  setOwner(owner: string) {
    if (!this.print || owner === this.options.owner) return;
    this.options.owner = owner;
    this.stamp(this.print.ctx, 900, Math.round((900 * PD) / PW));
    this.print.texture.needsUpdate = true;
    this.wake();
  }

  /* ── Light ──────────────────────────────────────────────────────────────── */

  /** The light of an hour; a caller can move it from the morning into the night. */
  setLight(light: PopupLight) {
    const { ground, sky, even, room } = this.lights;
    (this.scene.background as Color).set(light.ground);
    (ground.material as MeshStandardMaterial).color.set(light.ground);
    sky.color.set(light.sky);
    sky.groundColor.set(light.ground);
    sky.intensity = light.skyPower;
    even.color.set(light.sun).multiply(new Color(light.shadeTint));
    even.intensity = light.sunPower * light.shade;
    even.position.set(...light.position);
    room.color.set(light.sky);
    this.sun.color.set(light.sun);
    this.sun.intensity = light.sunPower * (1 - light.shade);
    this.sun.position.set(...light.position);
    this.cookieMaterial.uniforms.pane.value = light.window;
    this.wake();
  }

  private makeCookie(): ShaderMaterial {
    // Twigs with leaves, drawn once; the shader sways and blurs them.
    const { canvas, ctx } = sheet(512, 512);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = ctx.strokeStyle = '#fff';
    const twig = (x: number, y: number, angle: number, length: number, depth: number) => {
      const ex = x + Math.cos(angle) * length;
      const ey = y + Math.sin(angle) * length;
      ctx.lineWidth = 1.5 + depth * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(angle + 0.2) * length * 0.5, y + Math.sin(angle + 0.2) * length * 0.5, ex, ey);
      ctx.stroke();
      for (let t = 0.25; t <= 1; t += 0.19) for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(x + (ex - x) * t, y + (ey - y) * t);
        ctx.rotate(angle + s * (0.75 + t * 0.2));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(15, -11, 38, 0);
        ctx.quadraticCurveTo(15, 11, 0, 0);
        ctx.fill();
        ctx.restore();
      }
      if (depth > 0) { twig(ex, ey, angle - 0.5, length * 0.76, depth - 1); twig(ex, ey, angle + 0.42, length * 0.8, depth - 1); }
    };
    twig(-10, 70, 0.32, 120, 2);
    twig(520, 250, Math.PI * 0.92, 110, 2);
    twig(160, -10, 1.35, 90, 1);
    const leaves = new CanvasTexture(canvas);
    leaves.wrapS = leaves.wrapT = RepeatWrapping;
    return new ShaderMaterial({
      uniforms: { leaves: { value: leaves }, time: { value: 0 }, pane: { value: this.options.light.window } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        varying vec2 vUv; uniform sampler2D leaves; uniform float time; uniform float pane;
        float soft(vec2 p, float r){
          float sum = 0.0;
          for (int i = 0; i < 12; i++) { float a = float(i) * 2.399963; float d = r * sqrt((float(i) + 0.5) / 12.0); sum += texture2D(leaves, p + vec2(cos(a), sin(a)) * d).r; }
          return sum / 12.0;
        }
        float bar(float x, float half_, float blur){ return 1.0 - smoothstep(half_ - blur, half_ + blur, abs(x)); }
        void main(){
          vec2 p = vUv - 0.5;
          vec2 w = mat2(0.978, -0.208, 0.208, 0.978) * p;
          // A wide window: two bars down, one across.
          float frame = bar(w.x, 0.33, 0.014) * bar(w.y + 0.01, 0.3, 0.014);
          float bars = max(max(bar(w.x - 0.115, 0.0085, 0.006), bar(w.x + 0.115, 0.0085, 0.006)), bar(w.y - 0.07, 0.0075, 0.006));
          vec2 sway = vec2(sin(time * 0.5 + p.y * 5.0), cos(time * 0.41 + p.x * 4.0)) * 0.007;
          float near = soft((vUv - 0.5) * 1.75 + 0.5 + sway, 0.009);
          float far = soft((vUv - 0.5) * 1.3 + vec2(0.86, 0.33) + sway * 1.9, 0.03);
          float day = frame * (1.0 - bars * 0.9) * (1.0 - clamp(near * 0.85 + far * 0.5, 0.0, 0.88));
          float r = length((p - vec2(0.03, 0.0)) * vec2(1.0, 1.1));
          float lamp = pow(smoothstep(0.52, 0.06, r), 0.85) * (0.985 + 0.015 * sin(time * 1.7));
          float light = mix(lamp, day, pane);
          gl_FragColor = vec4(vec3(light), 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
  }

  /* ── Spreads ────────────────────────────────────────────────────────────── */

  private cut(figure: PopupFigure) {
    let pending = this.cuts.get(figure.id);
    if (!pending) {
      const cutting = figure.draw
        ? figure.draw().then((canvas): Cutout => ({ canvas, width: canvas.width, height: canvas.height }))
        : loadImage(figure.imageUrl ?? '').then((image) => cutFigure(image) ?? archCard(image));
      pending = cutting
        .then((cut) => ({ cut, texture: canvasTexture(cut.canvas, this.anisotropy) as Texture }))
        .catch(() => null);
      this.cuts.set(figure.id, pending);
    }
    return pending;
  }

  private build(index: number): Built | undefined {
    const spread = this.options.spreads[index];
    if (!spread) return undefined;
    const existing = this.built.get(index);
    if (existing) return existing;
    const root = new Group();
    const texture = (canvas: HTMLCanvasElement) => canvasTexture(canvas, this.anisotropy);
    const folds = [
      new Fold(texture(drawBack(spread.world, spread.key)), 1.2, 1.6, -0.58, 1.4, 0, 88),
      new Fold(texture(drawFront(spread.world, spread.key)), 1.1, 0.275, -0.12, 1.33, 0, 170),
    ];
    const built: Built = {
      root,
      folds,
      figures: [],
      picture: null,
      left: texture(drawPage(spread.world, 'left', { title: spread.title, text: spread.large ? undefined : spread.text, folio: index * 2 + 2, large: spread.large }, spread.key)),
      right: texture(drawPage(spread.world, 'right', { text: spread.large ? spread.text : undefined, folio: index * 2 + 3, large: spread.large }, spread.key)),
    };
    folds.forEach((fold) => root.add(...fold.halves));
    this.book.add(root);
    this.built.set(index, built);

    if (!spread.open) {
      void this.pictureCanvas(spread).then((canvas) => {
        if (!this.alive || this.built.get(index) !== built) return;
        const fold = new Fold(texture(canvas), 0.61, 1.22, -0.34, 1.44, 0, 110);
        fold.spring.value = 0;
        built.picture = fold;
        built.folds.push(fold);
        root.add(...fold.halves);
        this.wake();
      });
    }
    this.cast(built, index);
    return built;
  }

  /** Puts the paper figures of a double page on their places. */
  private cast(built: Built, index: number) {
    const { figures } = this.options.spreads[index];
    figures.slice(0, 3).forEach((figure, position) => {
      void this.cut(figure).then((result) => {
        // Somebody may have picked other figures meanwhile.
        if (!result || !this.alive || this.built.get(index) !== built || !this.options.spreads[index].figures.some((entry) => entry.id === figure.id)) return;
        const [x, z, height, turn] = figure.place ?? PLACES[position];
        const standee = new Standee(result.cut, result.texture, x, z, height, turn);
        standee.body.userData.figure = standee;
        standee.id = figure.id;
        built.figures.push(standee);
        built.root.add(standee.group);
        this.wake();
      });
    });
  }

  /**
   * Other pages in the same book. What changed is folded away and pops up
   * anew, everything else stays as it stands.
   */
  setSpreads(spreads: PopupSpread[]) {
    const before = this.options.spreads;
    this.options.spreads = spreads;
    const gone = new Set<string>();
    for (const [index, built] of [...this.built]) {
      const [old, next] = [before[index], spreads[index]];
      if (!next || old.key !== next.key || old.world !== next.world || old.title !== next.title || old.text !== next.text || old.imageUrl !== next.imageUrl || old.open !== next.open) {
        old.figures.forEach((figure) => gone.add(figure.id));
        this.drop(index);
        if (next) this.build(index);
      } else {
        const stays = new Set(next.figures.map((figure) => figure.id));
        const leaving = built.figures.filter((figure) => !stays.has(figure.id));
        if (!leaving.length && next.figures.every((figure) => old.figures.some((entry) => entry.id === figure.id))) continue;
        old.figures.forEach((figure) => gone.add(figure.id));
        built.figures.forEach((figure) => { figure.group.removeFromParent(); figure.dispose(); });
        built.figures = [];
        this.cast(built, index);
      }
    }
    // Drawn figures come in endless variations: keep only those that are still on a page.
    const used = new Set(spreads.flatMap((spread) => spread.figures.map((figure) => figure.id)));
    for (const id of gone) {
      if (used.has(id)) continue;
      void this.cuts.get(id)?.then((entry) => entry?.texture.dispose());
      this.cuts.delete(id);
    }
    this.paintPages();
    this.wake();
  }

  /** The prints of the open pages and of the leaf between them. */
  private paintPages() {
    const lower = this.turning ? Math.min(this.turning.from, this.turning.to) : this.index;
    this.showStatic(lower, this.turning ? lower + 1 : lower);
    if (!this.turning) return;
    this.paint(this.leafFront, this.built.get(lower)?.right);
    this.paint(this.leafBack, this.built.get(lower + 1)?.left);
  }

  private async pictureCanvas(spread: PopupSpread): Promise<HTMLCanvasElement> {
    const size = 1024;
    const { canvas, ctx } = sheet(size, size);
    const round = (inset: number, r: number) => { const path = new Path2D(); path.roundRect(inset, inset, size - inset * 2, size - inset * 2, r); return path; };
    ctx.fillStyle = '#fffaf0';
    ctx.fill(round(1, 34));
    const image = spread.drawPicture ? await spread.drawPicture().catch(() => null) : spread.imageUrl ? await loadImage(spread.imageUrl).catch(() => null) : null;
    ctx.save();
    ctx.clip(round(20, 18));
    if (image) {
      const scale = Math.max(size / image.width, size / image.height);
      ctx.drawImage(image, (size - image.width * scale) / 2, (size - image.height * scale) / 2, image.width * scale, image.height * scale);
    } else {
      const { page, mid } = WORLDS[spread.world];
      ctx.fillStyle = mix(page, '#fffaf0', 0.45);
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = mix(page, mid, 0.55);
      ctx.lineWidth = 9;
      ctx.setLineDash([30, 26]);
      ctx.stroke(round(120, 60));
    }
    ctx.restore();
    // The fold down the middle.
    const fold = ctx.createLinearGradient(size / 2 - 26, 0, size / 2 + 26, 0);
    fold.addColorStop(0, 'rgba(40, 20, 8, 0)'); fold.addColorStop(0.48, 'rgba(40, 20, 8, 0.12)'); fold.addColorStop(0.52, 'rgba(255, 255, 255, 0.16)'); fold.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = fold;
    ctx.fillRect(size / 2 - 26, 20, 52, size - 40);
    return canvas;
  }

  private drop(index: number) {
    const built = this.built.get(index);
    if (!built) return;
    this.built.delete(index);
    built.root.removeFromParent();
    built.folds.forEach((fold) => fold.dispose());
    built.figures.forEach((figure) => figure.dispose());
    built.left.dispose();
    built.right.dispose();
  }

  private paint(mesh: Mesh, texture: Texture | undefined) {
    const material = mesh.material as MeshStandardMaterial;
    if (!texture || material.map === texture) return;
    const first = !material.map;
    material.map = texture;
    if (first) material.needsUpdate = true;
  }

  private showStatic(left: number, right: number) {
    this.paint(this.leftPage, this.built.get(left)?.left);
    this.paint(this.rightPage, this.built.get(right)?.right);
  }

  /* ── Turning ────────────────────────────────────────────────────────────── */

  get count() { return this.options.spreads.length; }

  /** Turns to the neighbour; `held` lets a finger move the page. */
  private begin(direction: 1 | -1, held: boolean): boolean {
    const to = this.index + direction;
    if (!this.opened || this.turning || this.dive || to < 0 || to >= this.count) return false;
    this.build(to);
    const lower = Math.min(this.index, to);
    this.showStatic(lower, lower + 1);
    this.paint(this.leafFront, this.built.get(lower)?.right);
    this.paint(this.leafBack, this.built.get(lower + 1)?.left);
    this.turning = { from: this.index, to, angle: direction > 0 ? 0 : Math.PI, goal: direction > 0 ? Math.PI : 0, speed: 0, held };
    this.leaf.visible = true;
    this.wake();
    return true;
  }

  turn(direction: 1 | -1) {
    if (this.options.reducedMotion) { this.jump(this.index + direction); return; }
    if (this.begin(direction, false)) this.options.onIndex(this.index + direction);
    else if (!this.opened || this.turning) this.wish = clamp(this.wish + direction, -4, 4);
  }

  private followWish() {
    if (!this.wish) return;
    const direction = this.wish > 0 ? 1 : -1;
    this.wish = this.begin(direction, false) ? this.wish - direction : 0;
    if (this.turning) this.options.onIndex(this.turning.to);
  }

  private jump(to: number) {
    if (to < 0 || to >= this.count) return;
    this.build(to);
    this.index = to;
    this.showStatic(to, to);
    this.prune();
    this.settle = 3;
    this.options.onIndex(to);
    this.wake();
  }

  private prune(around = this.index) {
    for (const index of [...this.built.keys()]) if (Math.abs(index - around) > 1.5) this.drop(index);
  }

  /** Tells a driven book which page it should be on; it follows like a hand turning pages. */
  drive(goal: number) {
    const next = clamp(goal, -1, this.count);
    if (next === this.goal) return;
    this.goal = next;
    this.wake();
  }

  private follow(dt: number): boolean {
    const last = this.count - 1;
    const before = this.at;
    if (this.options.reducedMotion) this.at = Math.round(this.goal);
    else {
      this.at += clamp((this.goal - this.at) * (1 - Math.exp(-dt * 7)), -dt * 3.6, dt * 3.6);
      if (Math.abs(this.goal - this.at) < 0.0005) this.at = this.goal;
    }
    this.flow += ((this.at - before) / dt - this.flow) * Math.min(1, dt * 9);
    this.restedFor = Math.abs(this.flow) > 0.05 ? 0 : this.restedFor + dt;

    const cover = this.at < 0 ? this.at + 1 : this.at > last ? last + 1 - this.at : 1;
    this.cover.angle = Math.PI * ease(cover);
    this.opened = cover >= 1;

    const page = clamp(this.at, 0, last);
    const lower = Math.min(last, Math.floor(page + 0.0008));
    const share = page - lower;
    if (share > 0.0008 && lower < last) {
      if (this.turning?.from !== lower) {
        this.build(lower);
        this.build(lower + 1);
        this.index = lower;
        this.turning = { from: lower, to: lower + 1, angle: 0, goal: Math.PI, speed: 0, held: true };
        this.leaf.visible = true;
        this.paintPages();
        this.prune(lower + 0.5);
      }
      this.turning.angle = Math.PI * ease(share);
    } else if (this.turning || this.index !== lower || !this.built.has(lower)) {
      this.build(lower);
      this.turning = null;
      this.leaf.visible = false;
      this.index = lower;
      this.paintPages();
      this.prune(lower);
      // The neighbours are drawn while nobody turns a page.
      window.setTimeout(() => {
        if (!this.alive || this.turning || this.index !== lower) return;
        this.build(lower + 1);
        window.setTimeout(() => { if (this.alive && !this.turning && this.index === lower) this.build(lower - 1); }, 220);
      }, 240);
    }
    if (this.at !== before) this.options.onAt?.(this.at);
    return this.at !== this.goal || Math.abs(this.flow) > 0.01;
  }

  /** `travel` in canvas widths, to the left = forward. */
  dragTo(travel: number) {
    if (!this.turning && Math.abs(travel) > 0.02) this.begin(travel < 0 ? 1 : -1, true);
    const turning = this.turning;
    if (!turning?.held) return;
    const progress = clamp(Math.abs(travel) / 0.55);
    turning.angle = turning.goal > 0 ? progress * Math.PI : Math.PI - progress * Math.PI;
    this.wake();
  }

  dragEnd(speed: number) {
    const turning = this.turning;
    if (!turning?.held) return;
    turning.held = false;
    const forward = turning.goal > 0;
    const progress = forward ? turning.angle / Math.PI : 1 - turning.angle / Math.PI;
    const wanted = progress > 0.38 || (progress > 0.06 && Math.abs(speed) > 0.5);
    if (!wanted) turning.goal = forward ? 0 : Math.PI;
    else this.options.onIndex(turning.to);
    this.wake();
  }

  private finishTurn() {
    const turning = this.turning!;
    const arrived = turning.goal > 0 === turning.to > turning.from;
    this.turning = null;
    this.leaf.visible = false;
    if (arrived) this.index = turning.to;
    this.showStatic(this.index, this.index);
    this.prune();
    this.followWish();
    // Have the next scene ready before anyone asks for it.
    window.setTimeout(() => { if (this.alive && !this.turning) { this.build(this.index + 1); this.wake(); } }, 260);
  }

  /* ── Pointer ────────────────────────────────────────────────────────────── */

  point(x: number, y: number) { this.pointer.set(clamp(x, -1, 1), clamp(y, -1, 1)); this.wake(); }

  private hit(x: number, y: number): 'picture' | Standee | null {
    const built = this.built.get(this.index);
    if (!built || this.turning || !this.opened) return null;
    this.raycaster.setFromCamera(new Vector2(x, y), this.camera);
    const hits = this.raycaster.intersectObjects([...built.figures.map((figure) => figure.body), ...(built.picture?.halves ?? [])], false);
    if (!hits.length) return null;
    return (hits[0].object.userData.figure as Standee | undefined) ?? 'picture';
  }

  hover(x: number, y: number): boolean { return this.hit(x, y) !== null; }

  /** A tap: figures hop, everything else of the book opens the story. */
  tap(x: number, y: number): 'picture' | 'figure' | null {
    const hit = this.hit(x, y);
    if (hit instanceof Standee) { if (hit.hop === 0) hit.hop = 1; this.wake(); return 'figure'; }
    if (hit || !this.opened || this.turning) return hit;
    return this.raycaster.intersectObjects([this.leftPage, this.rightPage], false).length ? 'picture' : null;
  }

  /** The camera flies into the picture; resolves when it fills the view. */
  flyIn(): Promise<void> {
    if (this.options.reducedMotion || this.dive) return Promise.resolve();
    return new Promise((resolve) => { this.dive = { start: this.time, done: resolve }; this.wake(); });
  }

  /* ── Frame ──────────────────────────────────────────────────────────────── */

  /** `frame` is the part of the canvas the open book should fill; the table runs on around it. */
  resize(width: number, height: number, frame: PopupFrame) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setPixelRatio(this.sharpness());
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    const perUnit = Math.min(frame.width / 2.5, frame.height / 2.24);
    this.distance = this.height / perUnit / (2 * Math.tan((FOV * Math.PI) / 360));
    this.shift.set((frame.x + frame.width / 2 - this.width / 2) / this.width, (frame.y + frame.height / 2 - this.height / 2) / this.height);
    this.frameView(1);
    this.settle = 2;
    this.wake();
  }

  /** Paper edges want more than one pixel per point, but never more than about 3.4 million in all. */
  private sharpness() {
    const device = window.devicePixelRatio || 1;
    const wanted = this.width < 700 ? Math.min(device, 2) : clamp(device, 1.5, 1.75);
    return Math.max(0.8, Math.min(wanted, Math.sqrt(3.4e6 / (this.width * this.height))) * this.quality);
  }

  /** A machine that cannot keep up gets a slightly softer picture instead of a jerky one. */
  private watchPace(ms: number) {
    if (this.options.steadyQuality || ms > 400) return;
    this.pace += (ms - this.pace) * 0.08;
    this.paced += 1;
    if (this.paced < 50 || this.pace < 30 || this.quality < 0.6) return;
    this.quality *= 0.8;
    this.paced = 0;
    this.renderer.setPixelRatio(this.sharpness());
  }

  private frameView(share: number) {
    this.camera.setViewOffset(this.width, this.height, -this.shift.x * this.width * share, -this.shift.y * this.height * share, this.width, this.height);
  }

  /** 0 = the page is at its top, 1 = the shelf below has slid over the book. */
  scrollTo(progress: number) { this.scrolled = clamp(progress); this.wake(); }

  setVisible(visible: boolean) { this.visible = visible; if (visible) { this.last = 0; this.schedule(); } }

  private wake() { this.settle = Math.max(this.settle, 2); this.schedule(); }

  private schedule() { if (this.alive && this.visible && !this.frame) this.frame = requestAnimationFrame(this.step); }

  private lost = () => { this.alive = false; this.options.onLost(); };

  private step = (now: number) => {
    this.frame = 0;
    if (!this.alive || !this.visible) return;
    const elapsed = this.last ? clamp((now - this.last) / 1000, 0, 0.05) : 1 / 60;
    if (this.last) this.watchPace(now - this.last);
    this.last = now;
    this.time += elapsed;
    this.sinceDraw += elapsed;
    const { reducedMotion } = this.options;
    let moving = this.settle > 0;
    this.settle -= 1;

    if (this.options.driven) moving = this.follow(elapsed) || moving;
    // The cover opens once.
    else if (!this.opened) {
      this.cover.start += elapsed;
      this.cover.angle = Math.PI * ease((this.cover.start - 0.55) / 1.55);
      moving = true;
      if (this.cover.angle >= Math.PI) { this.opened = true; this.options.onOpen(); this.followWish(); window.setTimeout(() => { if (this.alive) { this.build(1); this.wake(); } }, 700); }
    }
    this.poseBook(this.cover.angle);

    const { turning } = this;
    if (turning) {
      moving = true;
      if (!turning.held) {
        const hurry = this.wish ? 3.2 : 1;
        const pull = hurry * (11 * (turning.goal - turning.angle) + (turning.goal > turning.angle ? 13 : -13));
        turning.speed += (pull - 6.4 * turning.speed) * elapsed;
        turning.angle += turning.speed * elapsed;
        const passed = turning.goal > 1 ? turning.angle >= turning.goal : turning.angle <= 0;
        if (passed) turning.angle = turning.goal;
      }
      // Pushed from outside, the leaf bows as much as it is hurried; its own weight does the rest.
      const bow = this.options.driven ? clamp(this.flow * 0.55, -0.6, 0.6) + Math.cos(turning.angle) * 0.12 : turning.to > turning.from ? 0.5 : -0.5;
      this.bendLeaf(turning.angle, -Math.sin(turning.angle) * bow);
      if (!turning.held && turning.angle === turning.goal) this.finishTurn();
    }
    const instant = reducedMotion;
    for (const [index, built] of this.built) {
      let right = 0;
      let left = this.cover.angle;
      let shown = index === this.index;
      if (this.turning) {
        const lower = Math.min(this.turning.from, this.turning.to);
        shown = index === lower || index === lower + 1;
        if (index === lower) { right = this.turning.angle; left = Math.PI; } else if (index === lower + 1) { right = 0; left = this.turning.angle; }
      }
      // Folded flat between two pages there is nothing to see.
      if (left - right < 0.1) shown = false;
      if (built.root.visible !== shown) {
        built.root.visible = shown;
        if (shown) this.prime(built, right, left);
      }
      if (!shown) { this.prime(built, 0, 0); continue; }
      for (const fold of built.folds) moving = fold.update(right, left, elapsed, instant) || moving;
      for (const figure of built.figures) moving = figure.update(right, left, elapsed, instant, reducedMotion ? 0 : this.time) || moving;
    }

    this.look.x += (this.pointer.x - this.look.x) * Math.min(1, elapsed * 4);
    this.look.y += (this.pointer.y - this.look.y) * Math.min(1, elapsed * 4);
    if (this.look.distanceTo(this.pointer) > 0.002) moving = true;
    moving = this.poseCamera() || moving;

    // At rest only the leaves in the light move: half the frame rate is plenty.
    if (moving || this.sinceDraw >= 1 / 31) {
      this.sinceDraw = 0;
      this.cookieMaterial.uniforms.time.value = reducedMotion ? 0 : this.time;
      this.renderer.setRenderTarget(this.cookie);
      this.renderer.render(this.cookieScene, this.cookieCamera);
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      if (!this.firstFrame) { this.firstFrame = true; this.options.onFirstFrame(); }
    }
    if (moving || !reducedMotion) this.schedule();
  };

  private prime(built: Built, right: number, left: number) {
    for (const fold of built.folds) fold.update(right, left, 0, true);
    for (const figure of built.figures) figure.update(right, left, 0, true, 0);
  }

  private poseBook(angle: number) {
    // Closed, the slab lies on top of the right half; open, it lies beside it.
    this.leftSlab.rotation.z = angle - Math.PI;
    const t = angle / Math.PI;
    this.spine.rotation.z = (Math.PI / 2) * (1 - t);
    this.spine.scale.x = TOP * 2 * (1 - t) + 0.06;
    this.spine.position.set(-0.012 * (1 - t), TOP * (1 - t) + 0.011 * t, 0);
    // The closed book lies in the middle and moves aside while it opens.
    this.book.position.x = (-PW / 2) * (1 - t);
  }

  private poseCamera(): boolean {
    const t = this.cover.angle / Math.PI;
    let azimuth = -0.05 + this.look.x * 0.15 + (this.options.reducedMotion ? 0 : Math.sin(this.time * 0.23) * 0.012);
    let elevation = 0.47 - this.look.y * 0.075 + (1 - t) * 0.42 + this.scrolled * 0.3;
    let distance = this.distance * (1 + (1 - t) * 0.04);
    const target = new Vector3(0, 0.12 + 0.42 * t, 0.06);
    let moving = false;
    if (this.options.driven) {
      // Every double page has its own camera; between two of them it rises and looks down on the leaf.
      const last = this.count - 1;
      const page = clamp(this.at, 0, last);
      const lower = Math.floor(page);
      const share = page - lower;
      const from = this.options.spreads[lower]?.shot;
      const to = this.options.spreads[Math.min(last, lower + 1)]?.shot;
      const between = (key: keyof PopupShot, rest: number) => rest + ((from?.[key] ?? rest) * (1 - ease(share)) + (to?.[key] ?? rest) * ease(share) - rest) * t;
      const air = Math.sin(share * Math.PI) * (this.options.reducedMotion ? 0 : 1);
      azimuth += between('turn', 0);
      elevation += between('tilt', 0) + air * 0.13;
      // Upright, the cover board needs more room than the open book.
      distance *= between('near', 1) * (1 + air * 0.05) * (1 + Math.sin(Math.PI * t) * (this.options.reducedMotion ? 0 : 0.24));
      if (!this.options.reducedMotion && t > 0.99) distance *= 1 - 0.045 * easeOut(this.restedFor / 9);
    }
    if (this.dive) {
      moving = true;
      const p = (this.time - this.dive.start) / 0.72;
      const e = ease(p) * 0.55 + easeOut(p) ** 3 * 0.45;
      azimuth *= 1 - e;
      elevation += (0.03 - elevation) * e;
      const fill = 1.02 / (2 * Math.tan((FOV * Math.PI) / 360)) / Math.max(1, this.width / this.height);
      distance += (fill - distance) * e;
      target.lerp(new Vector3(0, TOP + 0.61, -0.3), e);
      this.frameView(1 - e);
      if (p >= 1) { const { done } = this.dive; this.dive = { start: this.time - 0.72, done: () => {} }; done(); }
    }
    this.camera.position.set(
      target.x + Math.sin(azimuth) * Math.cos(elevation) * distance,
      target.y + Math.sin(elevation) * distance,
      target.z + Math.cos(azimuth) * Math.cos(elevation) * distance,
    );
    this.camera.lookAt(target);
    return moving;
  }

  dispose() {
    this.alive = false;
    cancelAnimationFrame(this.frame);
    this.canvas.removeEventListener('webglcontextlost', this.lost);
    for (const index of [...this.built.keys()]) this.drop(index);
    this.scene.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.geometry.dispose();
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        if (material instanceof MeshStandardMaterial) { material.map?.dispose(); material.bumpMap?.dispose(); }
        material.dispose();
      }
    });
    (this.cookieMaterial.uniforms.leaves.value as Texture).dispose();
    this.cookieMaterial.dispose();
    this.cookie.dispose();
    void Promise.all([...this.cuts.values()]).then((all) => all.forEach((entry) => entry?.texture.dispose()));
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
