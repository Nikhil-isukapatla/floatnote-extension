import React, { useEffect, useRef, useState } from 'react';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import Table from '@tiptap/extension-table';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import TableRow from '@tiptap/extension-table-row';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import TextStyle from '@tiptap/extension-text-style';
import Underline from '@tiptap/extension-underline';
import StarterKit from '@tiptap/starter-kit';
import {
  EditorContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  useEditor,
  type NodeViewProps,
} from '@tiptap/react';
import {
  Bold,
  CheckSquare,
  ChevronDown,
  Code,
  FileCode2,
  Heading1,
  Heading2,
  Highlighter,
  ImagePlus,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Palette,
  Quote,
  Redo2,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';
import { EDITOR_HIGHLIGHT_COLORS, EDITOR_TEXT_COLORS } from '../../shared/constants/defaults';
import { storageClient } from '../../shared/storage/client';
import { blobToDataUrl, computeSimpleChecksum } from '../../shared/utils/export';
import { isSafeImageSrc, isSafeUrl, sanitizeHtml } from '../../shared/utils/sanitize';
import { resolveAttachmentDataUrl } from '../../shared/storage/attachmentCache';

const ImageAttachmentNodeView: React.FC<NodeViewProps> = ({ node, selected }) => {
  const rawSrc = String(node.attrs.src ?? '');
  const attachmentId =
    typeof node.attrs.attachmentId === 'string' && node.attrs.attachmentId
      ? node.attrs.attachmentId
      : rawSrc.startsWith('floatnote-att://')
        ? rawSrc.replace('floatnote-att://', '')
        : '';
  const alt = typeof node.attrs.alt === 'string' ? node.attrs.alt : 'Note image';

  const [resolvedSrc, setResolvedSrc] = useState<string>(() =>
    !attachmentId && isSafeImageSrc(rawSrc) ? rawSrc : '',
  );
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setError(false);

    if (!attachmentId) {
      if (isSafeImageSrc(rawSrc)) {
        setResolvedSrc(rawSrc);
      } else {
        setError(true);
      }
      return;
    }

    void resolveAttachmentDataUrl(attachmentId).then((url) => {
      if (!active) return;
      if (url) {
        setResolvedSrc(url);
      } else {
        setError(true);
      }
    });

    return () => {
      active = false;
    };
  }, [attachmentId, rawSrc]);

  return (
    <NodeViewWrapper className="my-2">
      {error ? (
        <div className="rounded-lg border border-dashed border-fn-border bg-fn-bgSecondary px-3 py-4 text-center text-xs text-fn-textSecondary">
          Image attachment unavailable
        </div>
      ) : !resolvedSrc ? (
        <div className="h-24 w-full animate-pulse rounded-lg border border-fn-border bg-fn-bgSecondary" />
      ) : (
        <img
          src={resolvedSrc}
          alt={alt}
          className={`max-h-72 max-w-full rounded-lg border object-contain ${
            selected ? 'border-fn-accent ring-2 ring-fn-accent/40' : 'border-fn-border'
          }`}
        />
      )}
    </NodeViewWrapper>
  );
};

const FloatNoteImageExtension = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      attachmentId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-attachment-id'),
        renderHTML: (attributes) =>
          attributes.attachmentId ? { 'data-attachment-id': attributes.attachmentId } : {},
      },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(ImageAttachmentNodeView);
  },
});

interface TipTapEditorProps {
  itemId: string;
  contentHtml: string;
  onChange: (html: string, plainText: string, addedAttachmentId?: string) => void;
  onImageInserted?: (attachmentId: string) => void;
  onSaveShortcut?: () => void;
  readOnly?: boolean;
  compactToolbar?: boolean;
}

export const TipTapEditor: React.FC<TipTapEditorProps> = ({
  itemId,
  contentHtml,
  onChange,
  onImageInserted,
  onSaveShortcut,
  readOnly = false,
  compactToolbar = false,
}) => {
  const [showMoreTools, setShowMoreTools] = useState(!compactToolbar);
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [showColorMenu, setShowColorMenu] = useState<'text' | 'highlight' | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastExternalHtmlRef = useRef<string>(contentHtml);

  const handleImageFile = async (file: File): Promise<string | null> => {
    setUploadError(null);
    if (!file.type.startsWith('image/')) {
      setUploadError('Only image files (PNG, JPEG, GIF, WebP) can be attached.');
      return null;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Images larger than 10 MB are skipped to protect local storage.');
      return null;
    }
    try {
      const dataUrl = await blobToDataUrl(file);
      const checksum = await computeSimpleChecksum(dataUrl);
      const saved = await storageClient.saveAttachment({
        mimeType: file.type,
        fileName: file.name || 'image.png',
        sizeBytes: file.size,
        checksum,
        dataUrl,
      });
      onImageInserted?.(saved.id);
      return saved.id;
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to store image attachment.');
      return null;
    }
  };

  const editor = useEditor({
    editable: !readOnly,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
        },
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      FloatNoteImageExtension.configure({
        allowBase64: false,
      }),
      Placeholder.configure({
        placeholder: 'Start writing… First line becomes the note title.',
      }),
    ],
    content: sanitizeHtml(contentHtml || '<p></p>'),
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      const text = ed.getText({ blockSeparator: '\n' });
      lastExternalHtmlRef.current = html;
      onChange(html, text);
    },
    editorProps: {
      handleKeyDown: (_view, event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
          event.preventDefault();
          onSaveShortcut?.();
          return true;
        }
        return false;
      },
      handlePaste: (_view, event) => {
        const items = event.clipboardData?.items;
        if (!items) return false;
        const imageFiles: File[] = [];
        for (const item of Array.from(items)) {
          if (item.kind === 'file' && item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) imageFiles.push(file);
          }
        }
        if (imageFiles.length === 0) return false;
        event.preventDefault();
        void (async () => {
          for (const file of imageFiles) {
            const attId = await handleImageFile(file);
            if (attId && editor) {
              editor
                .chain()
                .focus()
                .setImage({
                  src: `floatnote-att://${attId}`,
                  alt: file.name || 'Pasted image',
                })
                .updateAttributes('image', { attachmentId: attId })
                .run();
            }
          }
        })();
        return true;
      },
      handleDrop: (_view, event) => {
        const files = event.dataTransfer?.files;
        if (!files || files.length === 0) return false;
        const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
        if (imageFiles.length === 0) return false;
        event.preventDefault();
        void (async () => {
          for (const file of imageFiles) {
            const attId = await handleImageFile(file);
            if (attId && editor) {
              editor
                .chain()
                .focus()
                .setImage({
                  src: `floatnote-att://${attId}`,
                  alt: file.name || 'Dropped image',
                })
                .updateAttributes('image', { attachmentId: attId })
                .run();
            }
          }
        })();
        return true;
      },
    },
  });

  // Sync external updates (e.g., switching selected note or cross-tab sync)
  useEffect(() => {
    if (!editor) return;
    if (contentHtml !== lastExternalHtmlRef.current) {
      lastExternalHtmlRef.current = contentHtml;
      editor.commands.setContent(sanitizeHtml(contentHtml || '<p></p>'), false);
    }
  }, [itemId, contentHtml, editor]);

  useEffect(() => {
    if (editor) {
      editor.setEditable(!readOnly);
    }
  }, [editor, readOnly]);

  if (!editor) {
    return (
      <div className="space-y-2 p-3">
        <div className="h-4 w-2/3 animate-pulse rounded bg-fn-bgSecondary" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-fn-bgSecondary" />
      </div>
    );
  }

  const ToolBtn: React.FC<{
    active?: boolean;
    disabled?: boolean;
    title: string;
    onClick: () => void;
    children: React.ReactNode;
  }> = ({ active, disabled, title, onClick, children }) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      aria-pressed={active}
      className={`rounded-md p-1.5 transition-colors disabled:opacity-35 ${
        active
          ? 'bg-fn-accent/25 text-fn-text'
          : 'text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text'
      }`}
    >
      {children}
    </button>
  );

  const applyLink = () => {
    const trimmed = linkUrlInput.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      setShowLinkDialog(false);
      return;
    }
    const candidate =
      /^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
    if (!isSafeUrl(candidate, false)) {
      setUploadError('Please enter a valid http://, https://, or mailto: link.');
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: candidate }).run();
    setShowLinkDialog(false);
    setLinkUrlInput('');
  };

  return (
    <div className="flex flex-1 flex-col min-h-0">
      {!readOnly && (
        <div className="border-b border-fn-border bg-fn-bg px-2 py-1">
          <div className="flex flex-wrap items-center gap-0.5">
            <ToolBtn
              title="Undo"
              disabled={!editor.can().undo()}
              onClick={() => editor.chain().focus().undo().run()}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </ToolBtn>
            <ToolBtn
              title="Redo"
              disabled={!editor.can().redo()}
              onClick={() => editor.chain().focus().redo().run()}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </ToolBtn>

            <span className="mx-1 h-4 w-px bg-fn-border" />

            <ToolBtn
              title="Bold (Ctrl+B)"
              active={editor.isActive('bold')}
              onClick={() => editor.chain().focus().toggleBold().run()}
            >
              <Bold className="h-3.5 w-3.5" />
            </ToolBtn>
            <ToolBtn
              title="Italic (Ctrl+I)"
              active={editor.isActive('italic')}
              onClick={() => editor.chain().focus().toggleItalic().run()}
            >
              <Italic className="h-3.5 w-3.5" />
            </ToolBtn>
            <ToolBtn
              title="Underline (Ctrl+U)"
              active={editor.isActive('underline')}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
            >
              <UnderlineIcon className="h-3.5 w-3.5" />
            </ToolBtn>
            <ToolBtn
              title="Strikethrough"
              active={editor.isActive('strike')}
              onClick={() => editor.chain().focus().toggleStrike().run()}
            >
              <Strikethrough className="h-3.5 w-3.5" />
            </ToolBtn>

            <span className="mx-1 h-4 w-px bg-fn-border" />

            <ToolBtn
              title="Bullet List"
              active={editor.isActive('bulletList')}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
            >
              <List className="h-3.5 w-3.5" />
            </ToolBtn>
            <ToolBtn
              title="Numbered List"
              active={editor.isActive('orderedList')}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </ToolBtn>
            <ToolBtn
              title="Interactive Checklist"
              active={editor.isActive('taskList')}
              onClick={() => editor.chain().focus().toggleTaskList().run()}
            >
              <CheckSquare className="h-3.5 w-3.5" />
            </ToolBtn>

            <button
              type="button"
              onClick={() => setShowMoreTools((v) => !v)}
              aria-label="Toggle advanced formatting"
              title="More formatting options"
              className={`ml-auto inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-[11px] font-medium text-fn-textSecondary hover:bg-fn-bgSecondary hover:text-fn-text ${
                showMoreTools ? 'bg-fn-bgSecondary text-fn-text' : ''
              }`}
            >
              <span>Format</span>
              <ChevronDown
                className={`h-3 w-3 transition-transform ${showMoreTools ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {showMoreTools && (
            <div className="mt-1 flex flex-wrap items-center gap-0.5 border-t border-fn-border/60 pt-1 relative">
              <ToolBtn
                title="Heading 1"
                active={editor.isActive('heading', { level: 1 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
              >
                <Heading1 className="h-3.5 w-3.5" />
              </ToolBtn>
              <ToolBtn
                title="Heading 2"
                active={editor.isActive('heading', { level: 2 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              >
                <Heading2 className="h-3.5 w-3.5" />
              </ToolBtn>
              <ToolBtn
                title="Blockquote"
                active={editor.isActive('blockquote')}
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
              >
                <Quote className="h-3.5 w-3.5" />
              </ToolBtn>
              <ToolBtn
                title="Inline Code"
                active={editor.isActive('code')}
                onClick={() => editor.chain().focus().toggleCode().run()}
              >
                <Code className="h-3.5 w-3.5" />
              </ToolBtn>
              <ToolBtn
                title="Code Block"
                active={editor.isActive('codeBlock')}
                onClick={() => editor.chain().focus().toggleCodeBlock().run()}
              >
                <FileCode2 className="h-3.5 w-3.5" />
              </ToolBtn>
              <ToolBtn
                title="Horizontal Divider"
                onClick={() => editor.chain().focus().setHorizontalRule().run()}
              >
                <Minus className="h-3.5 w-3.5" />
              </ToolBtn>

              <ToolBtn
                title="Link"
                active={editor.isActive('link')}
                onClick={() => {
                  const prevHref = String(editor.getAttributes('link').href ?? '');
                  setLinkUrlInput(prevHref);
                  setShowLinkDialog((v) => !v);
                  setShowColorMenu(null);
                }}
              >
                <LinkIcon className="h-3.5 w-3.5" />
              </ToolBtn>

              <ToolBtn
                title="Text Color"
                active={showColorMenu === 'text'}
                onClick={() => setShowColorMenu((v) => (v === 'text' ? null : 'text'))}
              >
                <Palette className="h-3.5 w-3.5" />
              </ToolBtn>

              <ToolBtn
                title="Highlight Color"
                active={showColorMenu === 'highlight' || editor.isActive('highlight')}
                onClick={() => setShowColorMenu((v) => (v === 'highlight' ? null : 'highlight'))}
              >
                <Highlighter className="h-3.5 w-3.5" />
              </ToolBtn>

              <ToolBtn
                title="Insert Table"
                active={editor.isActive('table')}
                onClick={() => {
                  if (editor.isActive('table')) {
                    editor.chain().focus().addRowAfter().run();
                  } else {
                    editor
                      .chain()
                      .focus()
                      .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                      .run();
                  }
                }}
              >
                <TableIcon className="h-3.5 w-3.5" />
              </ToolBtn>

              {editor.isActive('table') && (
                <ToolBtn
                  title="Delete Table"
                  onClick={() => editor.chain().focus().deleteTable().run()}
                >
                  <Trash2 className="h-3.5 w-3.5 text-fn-danger" />
                </ToolBtn>
              )}

              <ToolBtn title="Attach Image" onClick={() => fileInputRef.current?.click()}>
                <ImagePlus className="h-3.5 w-3.5" />
              </ToolBtn>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  void (async () => {
                    const attId = await handleImageFile(file);
                    if (attId) {
                      editor
                        .chain()
                        .focus()
                        .setImage({
                          src: `floatnote-att://${attId}`,
                          alt: file.name,
                        })
                        .updateAttributes('image', { attachmentId: attId })
                        .run();
                    }
                  })();
                  e.target.value = '';
                }}
              />
            </div>
          )}

          {showLinkDialog && (
            <div className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-fn-border bg-fn-bgSecondary p-1.5">
              <input
                type="url"
                value={linkUrlInput}
                onChange={(e) => setLinkUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyLink();
                  } else if (e.key === 'Escape') {
                    setShowLinkDialog(false);
                  }
                }}
                placeholder="https://example.com"
                className="flex-1 rounded border border-fn-border bg-fn-bg px-2 py-1 text-xs text-fn-text outline-none focus:border-fn-accent"
                autoFocus
              />
              <button
                type="button"
                onClick={applyLink}
                className="rounded bg-fn-accent px-2.5 py-1 text-xs font-semibold text-[#18181B]"
              >
                Apply
              </button>
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().unsetLink().run();
                  setShowLinkDialog(false);
                }}
                className="rounded px-2 py-1 text-xs text-fn-textSecondary hover:text-fn-text"
              >
                Unlink
              </button>
            </div>
          )}

          {showColorMenu === 'text' && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-fn-border bg-fn-bgSecondary p-1.5">
              <span className="text-[11px] font-medium text-fn-textSecondary px-1">Text:</span>
              {EDITOR_TEXT_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  title={c.label}
                  onClick={() => {
                    if (!c.value) {
                      editor.chain().focus().unsetColor().run();
                    } else {
                      editor.chain().focus().setColor(c.value).run();
                    }
                    setShowColorMenu(null);
                  }}
                  className="flex h-5 w-5 items-center justify-center rounded-full border border-fn-border text-[10px] font-bold"
                  style={{ backgroundColor: c.value || 'var(--fn-bg)' }}
                >
                  {!c.value ? 'A' : ''}
                </button>
              ))}
            </div>
          )}

          {showColorMenu === 'highlight' && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-fn-border bg-fn-bgSecondary p-1.5">
              <span className="text-[11px] font-medium text-fn-textSecondary px-1">Highlight:</span>
              {EDITOR_HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  title={c.label}
                  onClick={() => {
                    if (!c.value) {
                      editor.chain().focus().unsetHighlight().run();
                    } else {
                      editor.chain().focus().setHighlight({ color: c.value }).run();
                    }
                    setShowColorMenu(null);
                  }}
                  className="flex h-5 w-5 items-center justify-center rounded-full border border-fn-border text-[10px]"
                  style={{ backgroundColor: c.value || 'var(--fn-bg)' }}
                >
                  {!c.value ? '×' : ''}
                </button>
              ))}
            </div>
          )}

          {uploadError && (
            <p className="mt-1 text-[11px] text-fn-danger" role="alert">
              {uploadError}
            </p>
          )}
        </div>
      )}

      <div
        className="fn-editor-prose fn-scrollbar flex-1 overflow-y-auto px-3.5 py-2.5"
        onClick={() => {
          if (!readOnly && !editor.isFocused) {
            editor.commands.focus();
          }
        }}
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  );
};

export default TipTapEditor;
