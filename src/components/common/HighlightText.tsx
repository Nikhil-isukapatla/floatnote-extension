import React from 'react';
import { getHighlightSegments } from '../../shared/utils/search';

interface HighlightTextProps {
  text: string;
  query: string;
  className?: string;
}

export const HighlightText: React.FC<HighlightTextProps> = ({ text, query, className = '' }) => {
  if (!query.trim()) {
    return <span className={className}>{text}</span>;
  }

  const segments = getHighlightSegments(text, query);
  return (
    <span className={className}>
      {segments.map((seg, idx) =>
        seg.match ? (
          <mark
            key={`${idx}-${seg.text}`}
            className="rounded px-0.5 bg-[#FEF08A] text-[#1C1C1E] dark:bg-[#854D0E] dark:text-[#FEF08A]"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={`${idx}-${seg.text}`}>{seg.text}</React.Fragment>
        ),
      )}
    </span>
  );
};
