import type { ReactNode } from 'react';

type Props = {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
  id?: string;
};

export function Section({ eyebrow, title, subtitle, children, className = '', id }: Props) {
  return (
    <section id={id} className={`section ${className}`}>
      <div className="container-x">
        {(eyebrow || title || subtitle) && (
          <div className="mx-auto max-w-3xl text-center">
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            {title && (
              <h2 className="mt-3 font-display text-3xl text-white sm:text-4xl lg:text-5xl">
                {title}
              </h2>
            )}
            {subtitle && <p className="mt-4 text-base text-silver sm:text-lg">{subtitle}</p>}
          </div>
        )}
        <div className={eyebrow || title || subtitle ? 'mt-12' : ''}>{children}</div>
      </div>
    </section>
  );
}