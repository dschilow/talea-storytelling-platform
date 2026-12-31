import React from 'react';

import '../../../components/paperdoll/studio.css';

/** What this station of the studio asks. */
export const StepTitle: React.FC<{ title: string; children?: React.ReactNode }> = ({ title, children }) => (
  <header>
    <h2 className="studio-title">{title}</h2>
    {children ? <p className="mt-2 max-w-xl text-[16.5px] leading-snug text-[var(--talea-text-secondary)]">{children}</p> : null}
  </header>
);
