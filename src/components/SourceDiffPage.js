import React, { useState } from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';

const VERSION_LABELS = {
  '725': 'PHP 7 · GODO25',
  '825': 'PHP 8 · GODO25',
  '826': 'PHP 8 · GODO26',
};

// ── Unified diff → side-by-side pairs ────────────────────────────────────────
// Returns Array<{ before: Line|null, after: Line|null }>
// Line = { lineNo: number, text: string, type: 'context'|'removed'|'added' }

function parseSideBySide(diffText) {
  if (!diffText) return [];

  const lines  = diffText.split('\n');
  const result = [];
  let removed  = [];
  let added    = [];
  let bNo      = 1;
  let aNo      = 1;

  function flush() {
    const max = Math.max(removed.length, added.length);
    for (let i = 0; i < max; i++) {
      result.push({ before: removed[i] ?? null, after: added[i] ?? null });
    }
    removed = [];
    added   = [];
  }

  for (const line of lines) {
    // skip headers / "No newline" notice
    if (line.startsWith('---') || line.startsWith('+++') || line.startsWith('\\')) continue;

    const hm = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hm) {
      flush();
      bNo = +hm[1];
      aNo = +hm[2];
      continue;
    }

    if (line.startsWith('-')) {
      removed.push({ lineNo: bNo++, text: line.slice(1), type: 'removed' });
    } else if (line.startsWith('+')) {
      added.push({ lineNo: aNo++, text: line.slice(1), type: 'added' });
    } else {
      flush();
      const text = line.startsWith(' ') ? line.slice(1) : line;
      result.push({
        before: { lineNo: bNo++, text, type: 'context' },
        after:  { lineNo: aNo++, text, type: 'context' },
      });
    }
  }

  flush();
  return result;
}

// ── Copy pane code to clipboard ───────────────────────────────────────────────

const CopyIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="9" width="13" height="13" rx="2"/>
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
  </svg>
);

const CheckIcon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 6 9 17l-5-5"/>
  </svg>
);

// clipboard API 거부 환경(권한 미허용 등) 대비 폴백
function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}

function CopyButton({ rows }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    const text = rows.filter(Boolean).map((r) => r.text).join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      fallbackCopy(text);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button
      type="button"
      className={`pw-diff-pane__copy${copied ? ' pw-diff-pane__copy--copied' : ''}`}
      onClick={handleCopy}
      title="코드 복사"
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
      {copied ? '복사됨' : '복사'}
    </button>
  );
}

// ── One code pane (before / after) ───────────────────────────────────────────

function DiffPane({ label, labelCls, filePath, rows, side }) {
  const fileName = filePath.split('/').pop();
  return (
    <div className="pw-diff-pane">
      <div className="pw-diff-pane__header">
        <span className={`pw-diff-pane__label ${labelCls}`}>{label}</span>
        <span className="pw-diff-pane__path">{fileName}</span>
        <CopyButton rows={rows} />
      </div>
      <div className="pw-diff-pane__code">
        <table className="hljs-ln">
          <tbody>
            {rows.map((row, i) => {
              if (row === null) {
                return (
                  <tr key={i} className="hljs-ln-line pw-diff-line--placeholder">
                    <td className="hljs-ln-numbers"><span className="hljs-ln-n" data-line-number=" " /></td>
                    <td className="hljs-ln-code">&nbsp;</td>
                  </tr>
                );
              }
              const rowCls = [
                'hljs-ln-line',
                side === 'before' && row.type === 'removed' ? 'pw-diff-line--removed' : '',
                side === 'after'  && row.type === 'added'   ? 'pw-diff-line--added'   : '',
              ].filter(Boolean).join(' ');
              return (
                <tr key={i} className={rowCls}>
                  <td className="hljs-ln-numbers">
                    <span className="hljs-ln-n" data-line-number={row.lineNo} />
                  </td>
                  <td className="hljs-ln-code">{row.text || '\u00a0'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Single file diff block ────────────────────────────────────────────────────

function DiffFileBlock({ id, filePath, diffText }) {
  const pairs    = parseSideBySide(diffText);
  const before   = pairs.map(p => p.before);
  const after    = pairs.map(p => p.after);
  const addCnt   = after .filter(r => r?.type === 'added'  ).length;
  const delCnt   = before.filter(r => r?.type === 'removed').length;

  return (
    <div className="diff-file" id={id}>
      <div className="diff-file__bar">
        <span className="diff-file__name">{filePath}</span>
        <span className="diff-file__lines">
          {addCnt > 0 && <span className="stat-add">+{addCnt}</span>}
          {delCnt > 0 && <span className="stat-del">-{delCnt}</span>}
        </span>
      </div>
      {diffText ? (
        <div className="pw-diff-view">
          <DiffPane
            label="변경 전" labelCls="pw-diff-pane__label--old"
            filePath={filePath} rows={before} side="before"
          />
          <DiffPane
            label="변경 후" labelCls="pw-diff-pane__label--new"
            filePath={filePath} rows={after} side="after"
          />
        </div>
      ) : (
        <p className="sdv-no-diff">diff 데이터 없음</p>
      )}
    </div>
  );
}

// ── Breadcrumb chevron ────────────────────────────────────────────────────────

const ChevronRight = () => (
  <svg
    className="ncua-page-title__breadcrumb-separator"
    xmlns="http://www.w3.org/2000/svg" width="24" height="24"
    fill="none" viewBox="0 0 24 24" stroke="none"
  >
    <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m9 18 6-6-6-6"/>
  </svg>
);

// ── Shared page header ────────────────────────────────────────────────────────

function PageHeader({ version, date, subtitle, title }) {
  const versionLabel   = VERSION_LABELS[version] ?? version;
  const releaseNotesTo = `/release-notes-${version}`;
  const displayTitle   = title || '소스 변경 전체 보기';
  return (
    <header className="ncua-page-title sdv-page-title">
      <div className="ncua-page-title__page-header">
        <div className="ncua-page-title__header ncua-page-title__header--has-breadcrumb">
          <div className="ncua-page-title__container">
            <nav className="ncua-page-title__breadcrumb" aria-label="breadcrumb">
              <span className="ncua-page-title__breadcrumb-item">
                <Link to="/">홈</Link>
              </span>
              <ChevronRight />
              <span className="ncua-page-title__breadcrumb-item">
                <Link to={releaseNotesTo}>릴리즈노트</Link>
              </span>
              <ChevronRight />
              <span className="ncua-page-title__breadcrumb-current">{displayTitle}</span>
            </nav>
            <div className="ncua-page-title__title-row">
              <h1 className="ncua-page-title__title">{displayTitle}</h1>
              <span className="dc-version-pill">
                <span className="dc-version-pill__dot" />
                {versionLabel}
              </span>
            </div>
            <span className="page-title__sub">{subtitle}</span>
          </div>
        </div>
      </div>
    </header>
  );
}

// ── Diff legend ───────────────────────────────────────────────────────────────

function DiffLegend() {
  return (
    <div className="pw-diff-legend">
      <span className="pw-diff-legend__item">
        <span className="pw-diff-legend__swatch pw-diff-legend__swatch--added" />
        추가
      </span>
      <span className="pw-diff-legend__item">
        <span className="pw-diff-legend__swatch pw-diff-legend__swatch--removed" />
        삭제
      </span>
    </div>
  );
}

// ── Shared file list sidebar renderer ─────────────────────────────────────────
// files: Array<{ path, status, anchorId }>

function FileListSidebar({ totalCount, files }) {
  const [collapsed, setCollapsed] = useState(false);

  // data/skin/{device}/{skin}/... 은 skin > device > skin 3단계로 묶는다
  const groups = {};
  files.forEach(f => {
    const parts = f.path.split('/');
    const skinMatch = parts.length > 4 && parts[0] === 'data' && parts[1] === 'skin';
    const group = skinMatch ? 'skin' : (parts.length > 1 ? parts[0] : '기타');
    if (!groups[group]) groups[group] = { count: 0, files: [], devices: {} };
    const g = groups[group];
    g.count++;
    if (skinMatch) {
      const device = parts[2];
      const skin = parts[3];
      if (!g.devices[device]) g.devices[device] = {};
      if (!g.devices[device][skin]) g.devices[device][skin] = [];
      g.devices[device][skin].push({ ...f, dir: parts.slice(4, -1).join('/') + (parts.length > 5 ? '/' : '') });
    } else {
      g.files.push({ ...f, dir: parts.slice(1, -1).join('/') + (parts.length > 2 ? '/' : '') });
    }
  });

  const renderItem = f => {
    const name = f.path.split('/').pop();
    return (
      <a key={f.anchorId} className="src-item" href={`#${f.anchorId}`}>
        <span className="src-item__body">
          <span className="src-item__name">{name}</span>
          {f.dir && <span className="src-item__path">{f.dir}</span>}
        </span>
      </a>
    );
  };
  const countLabel = n => (
    <span style={{ fontWeight: 400, fontSize: 11, color: 'var(--gray-400)' }}>({n})</span>
  );

  return (
    <section
      className={`block block--source-list${collapsed ? ' block--source-list--collapsed' : ''}`}
      aria-labelledby="srcListTitle"
    >
      <div className="block__header">
        {!collapsed && <span className="block__title" id="srcListTitle">변경 파일 목록</span>}
        <div className="src-list-header-right">
          {!collapsed && <span className="block__summary">총 <b>{totalCount}</b>개</span>}
          <button
            className="src-list-toggle"
            onClick={() => setCollapsed(c => !c)}
            title={collapsed ? '파일 목록 펼치기' : '파일 목록 접기'}
          >
            <svg
              className={`src-list-toggle__icon${collapsed ? ' src-list-toggle__icon--open' : ''}`}
              xmlns="http://www.w3.org/2000/svg" width="16" height="16"
              fill="none" viewBox="0 0 24 24"
            >
              <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m15 18-6-6 6-6"/>
            </svg>
          </button>
        </div>
      </div>
      {!collapsed && (
        <div className="block__body">
          {Object.entries(groups).map(([group, g]) => (
            <div key={group}>
              <div className="src-group">
                {group}{' '}{countLabel(g.count)}
              </div>
              {g.files.map(renderItem)}
              {Object.entries(g.devices).map(([device, skins]) => (
                <div key={device} className="src-subgroup">
                  <div className="src-subgroup__label">
                    {device}{' '}{countLabel(Object.values(skins).reduce((n, l) => n + l.length, 0))}
                  </div>
                  {Object.entries(skins).map(([skin, skinFiles]) => (
                    <div key={skin} className="src-subgroup src-subgroup--skin">
                      <div className="src-subgroup__label">
                        {skin}{' '}{countLabel(skinFiles.length)}
                      </div>
                      {skinFiles.map(renderItem)}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ── Single diff page ──────────────────────────────────────────────────────────

function SingleDiffPage({ pageData }) {
  const { date, version, fileCount, files, diffs, title } = pageData;
  const versionLabel = VERSION_LABELS[version] ?? version;

  const sidebarFiles = files.map((f, i) => ({ ...f, anchorId: `file-${i}` }));
  const totalCount   = fileCount;

  return (
    <Layout title={`${title || date} 소스 변경 비교 | ${versionLabel}`}>
      <PageHeader version={version} date={date} subtitle={`변경 파일 수: ${totalCount}개`} title={title} />
      <div className="sdv-page-content">
        <div className="dc-split">
          <FileListSidebar totalCount={totalCount} files={sidebarFiles} />
          <div className="block block--diff">
            <div className="block__header">
              <span className="block__title">변경 파일 코드</span>
              <DiffLegend />
            </div>
            <div className="diff-scroll">
              {files.map((f, i) => (
                <DiffFileBlock
                  key={i}
                  id={`file-${i}`}
                  filePath={f.path}
                  diffText={diffs[f.path]}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}

// ── Combined diff page (전체 보기) ─────────────────────────────────────────────

function CombinedDiffPage({ pageData }) {
  const { date, version, items, title } = pageData;
  const versionLabel = VERSION_LABELS[version] ?? version;

  const totalCount = items.reduce((sum, item) => sum + (item.fileCount || 0), 0);
  const [collapsed, setCollapsed] = useState(false);

  return (
    <Layout title={`${title || date} 소스 변경 전체 보기 | ${versionLabel}`}>
      <PageHeader version={version} date={date} subtitle={`변경 파일 수: ${totalCount}개`} title={title} />
      <div className="sdv-page-content">
        <div className="dc-split">

          {/* Left — item name 기준 그룹 */}
          <section
            className={`block block--source-list${collapsed ? ' block--source-list--collapsed' : ''}`}
            aria-labelledby="srcListTitle"
          >
            <div className="block__header">
              {!collapsed && <span className="block__title" id="srcListTitle">변경 파일 목록</span>}
              <div className="src-list-header-right">
                {!collapsed && <span className="block__summary">총 <b>{totalCount}</b>개</span>}
                <button
                  className="src-list-toggle"
                  onClick={() => setCollapsed(c => !c)}
                  title={collapsed ? '파일 목록 펼치기' : '파일 목록 접기'}
                >
                  <svg
                    className={`src-list-toggle__icon${collapsed ? ' src-list-toggle__icon--open' : ''}`}
                    xmlns="http://www.w3.org/2000/svg" width="16" height="16"
                    fill="none" viewBox="0 0 24 24"
                  >
                    <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m15 18-6-6 6-6"/>
                  </svg>
                </button>
              </div>
            </div>
            {!collapsed && (
              <div className="block__body">
                {items.map((item, gi) => (
                  <div key={gi}>
                    <div className="src-group">{item.name}</div>
                    {(item.files || []).map((f, fi) => {
                      const parts = f.path.split('/');
                      const name  = parts[parts.length - 1];
                      const dir   = parts.length > 1 ? parts.slice(0, -1).join('/') + '/' : '';
                      return (
                        <a key={fi} className="src-item" href={`#g${gi}-f${fi}`}>
                          <span className="src-item__body">
                            <span className="src-item__name">{name}</span>
                            {dir && <span className="src-item__path">{dir}</span>}
                          </span>
                        </a>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Right — diff view */}
          <div className="block block--diff">
            <div className="block__header">
              <span className="block__title">변경 파일 코드</span>
              <DiffLegend />
            </div>
            <div className="diff-scroll">
              {items.map((item, gi) => (
                <div key={gi}>
                  <div className="diff-group-bar">{item.name}</div>
                  {(item.files || []).map((f, fi) => (
                    <DiffFileBlock
                      key={fi}
                      id={`g${gi}-f${fi}`}
                      filePath={f.path}
                      diffText={item.diffs?.[f.path]}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>
    </Layout>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────

export default function SourceDiffPage({ pageData }) {
  return Array.isArray(pageData.items)
    ? <CombinedDiffPage pageData={pageData} />
    : <SingleDiffPage pageData={pageData} />;
}
