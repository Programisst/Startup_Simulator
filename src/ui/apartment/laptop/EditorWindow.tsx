// Окно редактора кода: дерево файлов, вкладки, код с подсветкой, автодополнение, терминал.
// Всё кликается: файлы, папки, вкладки, крестики, терминал. Любые клавиши печатают код.
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Actions } from './actions';
import { highlightLine } from './highlight';
import { FileGlyph, Icon } from './icons';
import { ED } from './layout';
import { matchFiles, outlineOf, searchProject } from './logic';
import { PROJECT_FILES, TREE, visibleTree, type TermLine } from './project';
import type { EditorView, LaptopState } from './store';
import { TrafficLights } from './Traffic';

const CODE_TOP = ED.title + ED.tabs + ED.crumbs;

const CodeLine = memo(function CodeLine({ text }: { text: string }) {
  const tokens = useMemo(() => highlightLine(text), [text]);
  return (
    <>
      {tokens.map((t, i) => (
        <span key={i} className={`tk-${t.kind}`}>
          {t.text}
        </span>
      ))}
    </>
  );
});

const MinimapLine = memo(function MinimapLine({ text }: { text: string }) {
  const tokens = useMemo(() => highlightLine(text), [text]);
  return (
    <div className="ed-mini-line">
      {tokens.map((t, i) => (
        <span key={i} className={t.kind === 'space' ? 'mini-space' : `mini tk-bg-${t.kind}`} style={{ width: t.text.length * 1.25 }} />
      ))}
    </div>
  );
});

function identifiers(code: string): string[] {
  return [...new Set(code.match(/[A-Za-z_$][\w$]{2,}/g) ?? [])];
}

function currentSymbol(text: string): string | null {
  const all = [...text.matchAll(/(?:function|const|interface|type)\s+([A-Za-z_$][\w$]*)/g)];
  return all.length ? (all[all.length - 1]![1] ?? null) : null;
}

interface Props {
  s: LaptopState;
  actions: Actions;
  height: number;
  scrollable?: boolean;
}

export function EditorWindow({ s, actions, height, scrollable = false }: Props) {
  const { t } = useTranslation();
  const file = PROJECT_FILES[s.fileIndex];
  const text = file ? (s.texts[s.fileIndex] ?? '') : '';
  const lines = text.split('\n');
  const readOnly = !!file?.static;
  const caretLine = readOnly ? 0 : lines.length - 1;
  const caretCol = readOnly ? 0 : (lines[caretLine]?.length ?? 0);
  const focused = s.focus === 'editor' || !s.manual;

  const codeHeight = height - CODE_TOP - ED.status - (s.terminalOpen ? ED.panel : 0);
  const visible = Math.max(1, Math.floor(codeHeight / ED.line));
  const scroll = readOnly || scrollable ? 0 : Math.max(0, caretLine - visible + 4);
  const totalShown = Math.max(lines.length, visible + scroll);

  const words = useMemo(() => identifiers(file?.code ?? ''), [file?.code]);
  const typoWord = s.typo ? (/[\w$]+$/.exec(lines[caretLine] ?? '')?.[0] ?? '') : '';
  const symbol = file ? currentSymbol(readOnly ? file.code : text) : null;
  const justSaved = Date.now() - s.savedAt < 1600;
  const tree = visibleTree(s.collapsed);
  const language = !file ? '' : file.name.endsWith('.tsx') ? 'TypeScript JSX' : file.name.endsWith('.json') ? 'JSON' : file.name.endsWith('.md') ? 'Markdown' : 'TypeScript';

  const changed = PROJECT_FILES.map((f, index) => ({ f, index })).filter(({ index }) => s.uncommitted[index]);
  const matches = s.edView === 'search' ? searchProject(s.texts, s.edQuery) : [];
  const outline = s.outlineOpen && file ? outlineOf(readOnly ? file.code : text) : [];
  const quick = s.quickOpen ? matchFiles(PROJECT_FILES.map((f) => f.name), s.quickQuery) : [];
  const extensions = t('laptop.editor.ext.items', { returnObjects: true }) as { name: string; about: string }[];
  const views: { id: EditorView; icon: 'files' | 'search' | 'branch' | 'run' | 'blocks' }[] = [
    { id: 'files', icon: 'files' },
    { id: 'search', icon: 'search' },
    { id: 'git', icon: 'branch' },
    { id: 'run', icon: 'run' },
    { id: 'ext', icon: 'blocks' },
  ];
  /** Поле ввода боковой панели: печатают в него те же клавиши, что и в код, — когда на нём фокус. */
  const field = (value: string, focus: 'edsearch' | 'commit' | 'quick', placeholder: string) => (
    <div className={`ed-field${s.focus === focus ? ' focused' : ''}`} data-ed-field={focus} onClick={(e) => { e.stopPropagation(); actions.setFocus(focus); }}>
      {value || <span className="ed-field-ph">{placeholder}</span>}
      {s.focus === focus && <span key={s.keystroke} className="term-cursor" />}
    </div>
  );

  let suggestions: string[] = [];
  if (s.suggest) {
    const { prefix, word } = s.suggest;
    const others = words.filter((w) => w !== word && w.toLowerCase().startsWith(prefix[0]!.toLowerCase())).slice(0, 5);
    suggestions = [word, ...others];
  }

  return (
    <div className="ed">
      <div className="ed-title" style={{ height: ED.title }}>
        <TrafficLights app="editor" actions={actions} />
        <div className="ed-nav">
          <Icon name="back" size={15} />
          <Icon name="forward" size={15} />
        </div>
        <button type="button" className="ed-command" data-ed-quick onClick={() => actions.openQuick()}>
          <Icon name="search" size={13} />
          <span>{t('laptop.editor.search')}</span>
        </button>
        <div className="ed-title-tools">
          <button type="button" className="ed-tool" data-ed-sidebar onClick={() => actions.toggleSidebar()} aria-label={t('laptop.editor.sidebar')}>
            <Icon name="layout" size={15} />
          </button>
          <button type="button" className="ed-tool" onClick={() => actions.toggleTerminal()} aria-label={t('laptop.editor.empty.terminal')}>
            <Icon name="split" size={15} />
          </button>
          <Icon name="layout" size={15} />
        </div>
      </div>

      {s.quickOpen && (
        <div className="ed-quick" data-ed-quick-list onClick={(e) => e.stopPropagation()}>
          {field(s.quickQuery, 'quick', t('laptop.editor.quickPlaceholder'))}
          {quick.slice(0, 6).map((index, i) => (
            <button type="button" key={index} className={`ed-row${i === 0 ? ' selected' : ''}`} style={{ height: ED.treeRow, paddingLeft: 10 }} onClick={() => { actions.closeQuick(); actions.openFile(index); }}>
              <FileGlyph name={PROJECT_FILES[index]!.name} />
              <span className="ed-row-name">{PROJECT_FILES[index]!.name}</span>
              <span className="ed-git">{PROJECT_FILES[index]!.path.join('/')}</span>
            </button>
          ))}
        </div>
      )}

      <div className="ed-body" onClick={() => actions.closeQuick()}>
        <div className="ed-activity" style={{ width: ED.activity }}>
          {views.map((view) => (
            <button
              type="button"
              key={view.id}
              className={`ed-act${s.sidebarOpen && s.edView === view.id ? ' active' : ''}`}
              data-ed-view={view.id}
              title={t(`laptop.editor.views.${view.id}`)}
              aria-label={t(`laptop.editor.views.${view.id}`)}
              onClick={() => actions.setEditorView(view.id)}
            >
              <Icon name={view.icon} size={24} />
              {view.id === 'git' && changed.length > 0 && <b className="ed-badge">{changed.length}</b>}
            </button>
          ))}
          <div className="ed-act">
            <Icon name="spark" size={24} />
          </div>
          <div className="ed-act-spacer" />
          <div className="ed-act">
            <Icon name="account" size={24} />
          </div>
          <div className="ed-act">
            <Icon name="gear" size={24} />
          </div>
        </div>

        {s.sidebarOpen && (
          <div className="ed-sidebar" style={{ width: ED.sidebar }} data-ed-sidebar-view={s.edView}>
            <div className="ed-side-head">
              <span>{t(`laptop.editor.views.${s.edView}`)}</span>
              <Icon name="dotsH" size={16} />
            </div>

            {s.edView === 'files' && (
              <>
                <div className="ed-project">
                  <Icon name="chevronDown" size={14} />
                  PULSE-APP
                </div>
                <div className="ed-tree">
                  {tree.map((node) => {
                    const open = node.folder && !s.collapsed.includes(node.name);
                    return (
                      <button
                        type="button"
                        key={node.name + node.depth}
                        className={`ed-row${node.name === s.explorerSelected ? ' selected' : ''}${node.dim ? ' dim' : ''}${node.git ? ` git-${node.git}` : ''}`}
                        style={{ paddingLeft: 10 + node.depth * 12, height: ED.treeRow }}
                        onClick={() => actions.selectTreeRow(node.name, !!node.folder)}
                      >
                        {Array.from({ length: node.depth }, (_, i) => (
                          <i key={i} className="ed-guide" style={{ left: 16 + i * 12 }} />
                        ))}
                        {node.folder ? (
                          <span className={`ed-chev${open ? ' open' : ''}`}>
                            <Icon name="chevronRight" size={14} />
                          </span>
                        ) : (
                          <span className="ed-chev-space">
                            <FileGlyph name={node.name} />
                          </span>
                        )}
                        <span className="ed-row-name">{node.name}</span>
                        {node.git && <span className="ed-git">{node.git}</span>}
                      </button>
                    );
                  })}
                </div>
                <button type="button" className={`ed-side-section${s.outlineOpen ? ' open' : ''}`} data-ed-outline onClick={() => actions.toggleOutline()}>
                  <Icon name={s.outlineOpen ? 'chevronDown' : 'chevronRight'} size={14} />
                  {t('laptop.editor.outline')}
                </button>
                {s.outlineOpen && (
                  <div className="ed-outline">
                    {outline.length === 0 && <div className="ed-note">{t('laptop.editor.outlineEmpty')}</div>}
                    {outline.map((item) => (
                      <div key={item.name + item.line} className="ed-row ed-outline-row" style={{ height: ED.treeRow }}>
                        <span className="ed-sym">
                          <Icon name="method" size={13} />
                        </span>
                        <span className="ed-row-name">{item.name}</span>
                        <span className="ed-git">{item.line + 1}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="ed-side-section">
                  <Icon name="chevronRight" size={14} />
                  {t('laptop.editor.timeline')}
                </div>
              </>
            )}

            {s.edView === 'search' && (
              <div className="ed-view">
                {field(s.edQuery, 'edsearch', t('laptop.editor.searchPlaceholder'))}
                {s.edQuery.trim().length < 2 ? (
                  <div className="ed-note">{t('laptop.editor.searchHint')}</div>
                ) : matches.length === 0 ? (
                  <div className="ed-note">{t('laptop.editor.searchNone')}</div>
                ) : (
                  <>
                    <div className="ed-note">{t('laptop.editor.searchCount', { count: matches.length })}</div>
                    {matches.map((m, i) => (
                      <button type="button" key={i} className="ed-row ed-result" data-ed-result={m.file} onClick={() => actions.openSearchResult(m.file)}>
                        <FileGlyph name={PROJECT_FILES[m.file]!.name} />
                        <span className="ed-row-name">{PROJECT_FILES[m.file]!.name}</span>
                        <span className="ed-git">{m.line + 1}</span>
                        <span className="ed-result-text">{m.text}</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}

            {s.edView === 'git' && (
              <div className="ed-view">
                {field(s.commitMsg, 'commit', t('laptop.editor.git.message'))}
                <button type="button" className="ed-button" data-ed-commit disabled={changed.length === 0} onClick={() => actions.commit(t('laptop.editor.git.defaultMessage'))}>
                  ✓ {t('laptop.editor.git.commit')}
                </button>
                {changed.length === 0 ? (
                  <div className="ed-note">{t('laptop.editor.git.clean')}</div>
                ) : (
                  <>
                    <div className="ed-note">
                      {t('laptop.editor.git.changes')} · {changed.length}
                    </div>
                    {changed.map(({ f, index }) => (
                      <button type="button" key={f.name} className="ed-row git-M" data-ed-changed={f.name} style={{ height: ED.treeRow, paddingLeft: 10 }} onClick={() => actions.openFile(index)}>
                        <FileGlyph name={f.name} />
                        <span className="ed-row-name">{f.name}</span>
                        <span className="ed-git">M</span>
                      </button>
                    ))}
                  </>
                )}
                {s.commits > 0 && <div className="ed-note">{t('laptop.editor.git.done', { count: s.commits })}</div>}
              </div>
            )}

            {s.edView === 'run' && (
              <div className="ed-view">
                <div className="ed-note">{t('laptop.editor.run.lead')}</div>
                <button type="button" className="ed-button" data-ed-run disabled={s.termRunning} onClick={() => actions.runTests()}>
                  ▶ {t(s.termRunning ? 'laptop.editor.run.running' : 'laptop.editor.run.button')}
                </button>
                {PROJECT_FILES.filter((f) => !f.static).map((f) => (
                  <div key={f.name} className="ed-row" style={{ height: ED.treeRow, paddingLeft: 10 }}>
                    <FileGlyph name={f.name} />
                    <span className="ed-row-name">{f.testFile.split('/').pop()}</span>
                    <span className="ed-git">{t('laptop.editor.run.tests', { count: f.tests })}</span>
                  </div>
                ))}
              </div>
            )}

            {s.edView === 'ext' && (
              <div className="ed-view">
                {extensions.map((ext, index) => (
                  <div key={ext.name} className="ed-ext">
                    <div>
                      <b>{ext.name}</b>
                      <span>{ext.about}</span>
                    </div>
                    <button type="button" className={`ed-button small${s.extOn.includes(index) ? ' on' : ''}`} data-ed-ext={index} onClick={() => actions.toggleExtension(index)}>
                      {t(s.extOn.includes(index) ? 'laptop.editor.ext.installed' : 'laptop.editor.ext.install')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="ed-main">
          <div className="ed-tabs" style={{ height: ED.tabs }}>
            {s.openFiles.map((index) => {
              const f = PROJECT_FILES[index]!;
              const active = index === s.fileIndex;
              const node = TREE.find((n) => n.name === f.name);
              return (
                <div key={f.name} className={`ed-tab${active ? ' active' : ''}${node?.git ? ` git-${node.git}` : ''}`} onClick={() => actions.openFile(index)}>
                  <FileGlyph name={f.name} />
                  <span>{f.name}</span>
                  <button
                    type="button"
                    className="ed-tab-close"
                    onClick={(e) => {
                      e.stopPropagation();
                      actions.closeFile(index);
                    }}
                  >
                    {s.dirty[index] ? <i className="ed-dirty" /> : null}
                    <Icon name="close" size={13} />
                  </button>
                </div>
              );
            })}
            <div className="ed-tabs-fill" />
            <div className="ed-tabs-tools">
              <Icon name="split" size={15} />
              <Icon name="dotsH" size={15} />
            </div>
          </div>

          {file ? (
            <>
              <div className="ed-crumbs" style={{ height: ED.crumbs }}>
                {file.path.map((p) => (
                  <span key={p} className="ed-crumb">
                    {p}
                    <Icon name="chevronRight" size={12} />
                  </span>
                ))}
                <span className="ed-crumb">
                  <FileGlyph name={file.name} />
                  {file.name}
                </span>
                {symbol && (
                  <span className="ed-crumb">
                    <Icon name="chevronRight" size={12} />
                    <span className="ed-sym">
                      <Icon name="method" size={13} />
                    </span>
                    {symbol}
                  </span>
                )}
                {readOnly && <span className="ed-readonly">{t('laptop.editor.readonly')}</span>}
              </div>

              <div key={scrollable ? s.fileIndex : undefined} className={`ed-code${scrollable ? ' scrollable' : ''}${focused ? ' focused' : ''}`} style={{ height: codeHeight }} onClick={() => actions.setFocus('editor')}>
                <div className="ed-code-inner" style={{ transform: `translateY(${-scroll * ED.line}px)`, height: scrollable ? totalShown * ED.line : undefined }}>
                  <div className="ed-current" style={{ top: caretLine * ED.line }} />
                  {Array.from({ length: totalShown }, (_, i) => {
                    const line = lines[i];
                    const indent = line ? Math.floor((/^ */.exec(line)?.[0].length ?? 0) / 2) : 0;
                    return (
                      <div key={i} className="ed-line" style={{ top: i * ED.line }}>
                        <span className={`ed-num${i === caretLine ? ' current' : ''}`}>{line !== undefined ? i + 1 : ''}</span>
                        <span className="ed-text">
                          {Array.from({ length: indent }, (_, k) => (
                            <i key={k} className="ed-indent" style={{ left: `${k * 2}ch` }} />
                          ))}
                          {line !== undefined && <CodeLine text={line} />}
                        </span>
                      </div>
                    );
                  })}
                  <div className="ed-caret-layer" style={{ top: caretLine * ED.line }}>
                    {typoWord && <span className="ed-squiggle" style={{ left: `${caretCol - typoWord.length}ch`, width: `${typoWord.length}ch` }} />}
                    {focused && <span key={s.keystroke} className="ed-caret" style={{ left: `${caretCol}ch` }} />}
                    {s.suggest && (
                      <div className="ed-suggest" style={{ left: `${caretCol - s.suggest.prefix.length}ch` }}>
                        {suggestions.map((w, i) => {
                          const method = file.code.includes(`${w}(`);
                          return (
                            <div key={w} className={`ed-suggest-row${i === 0 ? ' selected' : ''}`}>
                              <span className={method ? 'sg-method' : 'sg-var'}>
                                <Icon name={method ? 'method' : 'variable'} size={14} />
                              </span>
                              <span className="sg-label">
                                <b>{w.slice(0, s.suggest!.prefix.length)}</b>
                                {w.slice(s.suggest!.prefix.length)}
                              </span>
                              {i === 0 && <span className="sg-detail">{method ? '(method)' : t('laptop.editor.suggestHint')}</span>}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
                <div className="ed-minimap">
                  <div className="ed-mini-inner" style={{ transform: `translateY(${-Math.max(0, scroll - 20) * 3}px)` }}>
                    {lines.map((l, i) => (
                      <MinimapLine key={i} text={l} />
                    ))}
                    <div className="ed-mini-view" style={{ top: scroll * 3, height: visible * 3 }} />
                  </div>
                </div>
                <div className="ed-scrollbar">
                  <div className="ed-thumb" style={{ top: `${(scroll / totalShown) * 100}%`, height: `${(visible / totalShown) * 100}%` }} />
                </div>
              </div>
            </>
          ) : (
            <div className="ed-empty" style={{ height: height - ED.title - ED.tabs - ED.status }}>
              <div className="ed-empty-mark">{'</>'}</div>
              <div className="ed-empty-keys">
                <span>{t('laptop.editor.empty.open')}</span>
                <kbd>⌘ P</kbd>
                <span>{t('laptop.editor.empty.terminal')}</span>
                <kbd>⌃ `</kbd>
                <span>{t('laptop.editor.empty.save')}</span>
                <kbd>⌘ S</kbd>
              </div>
            </div>
          )}

          <div className={`ed-panel${s.terminalOpen ? ' open' : ''}${s.focus === 'terminal' ? ' focused' : ''}`} style={{ height: ED.panel }} onClick={() => actions.setFocus(s.edPanel === 3 ? 'terminal' : 'editor')}>
            <div className="ed-panel-head">
              {(t('laptop.editor.panels', { returnObjects: true }) as string[]).map((p, i) => (
                <button
                  type="button"
                  key={p}
                  className={`ed-panel-tab${i === s.edPanel ? ' active' : ''}`}
                  data-ed-panel={i}
                  onClick={(e) => {
                    e.stopPropagation();
                    actions.setEditorPanel(i);
                  }}
                >
                  {p.toUpperCase()}
                </button>
              ))}
              <div className="ed-panel-fill" />
              <span className="ed-panel-shell">
                <Icon name="remote" size={13} /> zsh
              </span>
              <Icon name="plus" size={14} />
              <Icon name="split" size={14} />
              <button
                type="button"
                className="ed-tool"
                onClick={(e) => {
                  e.stopPropagation();
                  actions.clearTerminal();
                }}
              >
                <Icon name="trash" size={14} />
              </button>
              <Icon name="dotsH" size={14} />
              <button
                type="button"
                className="ed-tool"
                onClick={(e) => {
                  e.stopPropagation();
                  actions.toggleTerminal(false);
                }}
              >
                <Icon name="close" size={14} />
              </button>
            </div>
            {s.edPanel !== 3 && (
              <div className="ed-term" data-ed-panel-body={s.edPanel}>
                {s.edPanel === 0 && <div className="term-row term-muted">{t('laptop.editor.problemsNone')}</div>}
                {s.edPanel === 1 && (t('laptop.editor.output', { returnObjects: true }) as string[]).map((line) => <div key={line} className="term-row term-muted">{line}</div>)}
                {s.edPanel === 2 && <div className="term-row term-muted">{t('laptop.editor.debugEmpty')}</div>}
                {s.edPanel === 4 && <div className="term-row">{t('laptop.editor.ports')}</div>}
              </div>
            )}
            <div className="ed-term" hidden={s.edPanel !== 3}>
              {s.terminal.slice(-11).map((l, i) => (
                <TermRow key={s.terminal.length - 11 + i} line={l} />
              ))}
              {!s.termRunning && (
                <div className="term-row">
                  <span className="term-user">founder@laptop</span> <span className="term-dir">pulse-app</span> <span className="term-sign">%</span> {s.termInput}
                  {(s.focus === 'terminal' || !s.manual) && <span key={s.keystroke} className="term-cursor" />}
                </div>
              )}
              {s.termRunning && <div className="term-row term-spin">⠋</div>}
            </div>
          </div>
        </div>
      </div>

      <div className="ed-status" style={{ height: ED.status }}>
        <span className="st-remote">
          <Icon name="remote" size={13} />
        </span>
        <span className="st-item">
          <Icon name="branch" size={13} /> main*
        </span>
        <span className="st-item">
          <Icon name="sync" size={13} /> 0↓ 1↑
        </span>
        <span className="st-item">
          <Icon name="error" size={13} /> 0 <Icon name="warning" size={13} /> 0
        </span>
        {justSaved && <span className="st-item st-saved">✓ {t('laptop.editor.saved')}</span>}
        {s.manual && s.focus === 'editor' && !readOnly && file && <span className="st-item st-hint">{t('laptop.autopilot.typeHint')}</span>}
        <span className="st-fill" />
        {file && <span className="st-item">{t('laptop.editor.line', { line: caretLine + 1, col: caretCol + 1 })}</span>}
        <span className="st-item">{t('laptop.editor.spaces')}</span>
        <span className="st-item">UTF-8</span>
        <span className="st-item">LF</span>
        {file && (
          <span className="st-item">
            <Icon name="braces" size={13} /> {language}
          </span>
        )}
        <span className="st-item">
          <Icon name="bell" size={13} />
        </span>
      </div>
    </div>
  );
}

function TermRow({ line }: { line: TermLine }) {
  if (line.tone === 'prompt') {
    const cmd = line.text.split('% ')[1] ?? '';
    return (
      <div className="term-row">
        <span className="term-user">founder@laptop</span> <span className="term-dir">pulse-app</span> <span className="term-sign">%</span> {cmd}
      </div>
    );
  }
  if (line.tone === 'ok' && line.text.startsWith(' ✓')) {
    return (
      <div className="term-row">
        <span className="term-ok">{line.text.slice(0, 3)}</span>
        <span>{line.text.slice(3).replace(/\(\d+ tests\).*/, '')}</span>
        <span className="term-muted">{/\(\d+ tests\).*/.exec(line.text)?.[0]}</span>
      </div>
    );
  }
  if (line.tone === 'accent' && line.text.startsWith(' RUN')) {
    return (
      <div className="term-row">
        <span className="term-badge"> RUN </span>
        <span className="term-muted">{line.text.replace(' RUN ', '')}</span>
      </div>
    );
  }
  if (line.tone === 'bold' && line.text.includes('passed')) {
    const [label, rest] = line.text.split(/(?<=Files|Tests)\s+/);
    return (
      <div className="term-row">
        <span className="term-muted">{label} </span>
        <span className="term-pass">{rest?.split(' (')[0]}</span>
        <span className="term-muted"> ({rest?.split(' (')[1]}</span>
      </div>
    );
  }
  return <div className={`term-row term-${line.tone ?? 'plain'}`}>{line.text || ' '}</div>;
}
