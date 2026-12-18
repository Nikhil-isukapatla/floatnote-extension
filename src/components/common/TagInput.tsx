import React, { useState } from 'react';
import { Hash, Plus, X } from 'lucide-react';

interface TagInputProps {
  tags: string[];
  onChange: (nextTags: string[]) => void;
  placeholder?: string;
}

export const TagInput: React.FC<TagInputProps> = ({ tags, onChange, placeholder = 'Add tag…' }) => {
  const [draft, setDraft] = useState('');

  const addTag = (raw: string) => {
    const cleaned = raw.trim().replace(/^#+/, '').slice(0, 40);
    if (!cleaned) return;
    if (!tags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      onChange([...tags, cleaned]);
    }
    setDraft('');
  };

  const removeTag = (target: string) => {
    onChange(tags.filter((t) => t !== target));
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tags.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 rounded-md border border-fn-border bg-fn-bgSecondary px-2 py-0.5 text-[11px] font-medium text-fn-text"
        >
          <Hash className="h-2.5 w-2.5 text-fn-accent" />
          <span>{tag}</span>
          <button
            type="button"
            onClick={() => removeTag(tag)}
            aria-label={`Remove tag ${tag}`}
            className="rounded p-0.5 text-fn-textSecondary hover:text-fn-text"
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </span>
      ))}
      <div className="inline-flex items-center gap-1">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              addTag(draft);
            } else if (e.key === 'Backspace' && !draft && tags.length > 0) {
              onChange(tags.slice(0, -1));
            }
          }}
          placeholder={placeholder}
          aria-label="Add tag"
          className="w-24 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-[11px] text-fn-text placeholder:text-fn-textSecondary focus:border-fn-border focus:bg-fn-bgSecondary focus:outline-none"
        />
        {draft.trim() && (
          <button
            type="button"
            onClick={() => addTag(draft)}
            aria-label="Confirm add tag"
            className="rounded bg-fn-accent/20 p-0.5 text-fn-text hover:bg-fn-accent/35"
          >
            <Plus className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
};
