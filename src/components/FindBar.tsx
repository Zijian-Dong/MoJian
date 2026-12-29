import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { ArrowDown, ArrowUp, CaseSensitive, Regex, WholeWord, X } from 'lucide-react';

interface FindBarProps {
  editor: Editor;
  replaceMode: boolean;
  onClose: () => void;
}

export function FindBar({ editor, replaceMode, onClose }: FindBarProps) {
  const [query, setQuery] = useState(() => {
    const { from, to, empty } = editor.state.selection;
    if (empty || to - from > 160) return '';
    return editor.state.doc.textBetween(from, to, ' ').replace(/\s+/g, ' ').trim();
  });
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [resultsCount, setResultsCount] = useState(0);
  const [currentIndex, setCurrentIndex] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const readStorage = () => {
    const storage = editor.storage.findAndReplace as
      | { results?: Array<{ from: number; to: number }>; currentIndex?: number | null; searchTerm?: string }
      | undefined;
    setResultsCount(storage?.results?.length ?? 0);
    setCurrentIndex(storage?.currentIndex ?? null);
  };

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
    const handle = () => readStorage();
    editor.on('transaction', handle);
    return () => {
      editor.off('transaction', handle);
      editor.commands.clearSearch();
    };
    // Only on mount/unmount; search state is applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  useEffect(() => {
    editor.commands.setSearchTerm(query);
    readStorage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, query]);

  useEffect(() => {
    editor.commands.setReplaceTerm(replacement);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, replacement]);

  useEffect(() => {
    editor.commands.setCaseSensitive(caseSensitive);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, caseSensitive]);

  useEffect(() => {
    editor.commands.setUseRegex(useRegex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, useRegex]);

  useEffect(() => {
    editor.commands.setWholeWord(wholeWord);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, wholeWord]);

  useEffect(() => {
    if (replaceMode) {
      replaceInputRef.current?.focus();
      replaceInputRef.current?.select();
    }
  }, [replaceMode]);

  const focusSearchInput = () => {
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  };

  const goNext = () => {
    editor.commands.goToNextResult();
    focusSearchInput();
  };

  const goPrev = () => {
    editor.commands.goToPreviousResult();
    focusSearchInput();
  };

  const replaceOne = () => {
    editor.commands.replace();
    readStorage();
    replaceInputRef.current?.focus();
  };

  const replaceAll = () => {
    editor.commands.replaceAll();
    readStorage();
    replaceInputRef.current?.focus();
  };

  const displayIndex = currentIndex !== null && currentIndex >= 0 ? currentIndex + 1 : 0;

  return (
    <div className="findbar" role="search" aria-label="查找和替换">
      <div className="findbar-row">
        <div className="findbar-field">
          <input
            ref={inputRef}
            className="findbar-input"
            type="text"
            value={query}
            placeholder="查找…"
            aria-label="查找内容"
            spellCheck={false}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                if (event.shiftKey) goPrev();
                else goNext();
              } else if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
              }
            }}
          />
          <span className="findbar-count" aria-live="polite">
            {query ? `${displayIndex}/${resultsCount}` : '0/0'}
          </span>
        </div>
        <div className="findbar-options">
          <button
            type="button"
            className={`findbar-option${caseSensitive ? ' is-active' : ''}`}
            title="区分大小写"
            aria-label="区分大小写"
            aria-pressed={caseSensitive}
            onClick={() => setCaseSensitive((value) => !value)}
          >
            <CaseSensitive size={15} strokeWidth={2} />
          </button>
          <button
            type="button"
            className={`findbar-option${wholeWord ? ' is-active' : ''}`}
            title="全字匹配"
            aria-label="全字匹配"
            aria-pressed={wholeWord}
            onClick={() => setWholeWord((value) => !value)}
          >
            <WholeWord size={15} strokeWidth={2} />
          </button>
          <button
            type="button"
            className={`findbar-option${useRegex ? ' is-active' : ''}`}
            title="正则表达式"
            aria-label="正则表达式"
            aria-pressed={useRegex}
            onClick={() => setUseRegex((value) => !value)}
          >
            <Regex size={15} strokeWidth={2} />
          </button>
        </div>
        <div className="findbar-nav">
          <button type="button" className="findbar-icon-button" title="查找上一个  Shift+F3" aria-label="查找上一个" onClick={goPrev}>
            <ArrowUp size={16} strokeWidth={2} />
          </button>
          <button type="button" className="findbar-icon-button" title="查找下一个  F3 / Enter" aria-label="查找下一个" onClick={goNext}>
            <ArrowDown size={16} strokeWidth={2} />
          </button>
          <button type="button" className="findbar-icon-button findbar-close" title="关闭  Esc" aria-label="关闭查找栏" onClick={onClose}>
            <X size={16} strokeWidth={2} />
          </button>
        </div>
      </div>
      {replaceMode ? (
        <div className="findbar-row findbar-replace-row">
          <input
            ref={replaceInputRef}
            className="findbar-input findbar-replace-input"
            type="text"
            value={replacement}
            placeholder="替换为…"
            aria-label="替换为"
            spellCheck={false}
            onChange={(event) => setReplacement(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                replaceOne();
              } else if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
              }
            }}
          />
          <div className="findbar-replace-actions">
            <button type="button" className="findbar-text-button" onClick={replaceOne} disabled={resultsCount === 0}>
              替换
            </button>
            <button type="button" className="findbar-text-button" onClick={replaceAll} disabled={resultsCount === 0}>
              全部替换
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
