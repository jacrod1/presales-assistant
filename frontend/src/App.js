// frontend/src/App.js
import React, { useState } from 'react';
import { Download } from 'lucide-react';

function classNames(...xs) {
  return xs.filter(Boolean).join(' ');
}

export default function App() {
  const [companyName, setCompanyName] = useState('');
  const [loading, setLoading] = useState(false);
  const [researchData, setResearchData] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [error, setError] = useState('');

  async function startResearch() {
    setLoading(true);
    setError('');
    try {
      const r = await fetch('http://localhost:3000/api/research/company', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyName: companyName.trim() })
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json();
      setResearchData(data);
      setActiveTab('overview');
    } catch (e) {
      setError(e.message || 'Failed to fetch research');
    } finally {
      setLoading(false);
    }
  }

  async function runDeepDive() {
    if (!companyName.trim()) return;
    setLoading(true);
    setError('');
    try {
      const r = await fetch('http://localhost:3000/api/research/deep-dive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyName })
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const deep = await r.json();
      setResearchData(prev => ({ ...(prev || {}), deepDive: deep }));
      setActiveTab('deep-dive');
    } catch (e) {
      setError(e.message || 'Deep dive failed');
    } finally {
      setLoading(false);
    }
  }

  async function clearCache() {
    if (!companyName.trim()) return;
    await fetch(`http://localhost:3000/api/research/cache?key=${encodeURIComponent(companyName)}`, { method: 'DELETE' });
    alert(`Cache cleared for ${companyName}`);
  }

  function exportReport() {
    if (!researchData) return;
    const blob = new Blob([JSON.stringify(researchData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${companyName || 'report'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      {/* Tailwind CDN fallback if not installed */}
      {/* <script src="https://cdn.tailwindcss.com"></script> */}

      <div className="mx-auto max-w-6xl px-6 py-8">
        <h1 className="text-2xl font-bold mb-6">Pre-Sales Research Assistant</h1>

        {/* Input */}
        <div className="flex gap-3 items-center">
          <input
            className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Enter a company (e.g., Contoso)"
            value={companyName}
            onChange={e => setCompanyName(e.target.value)}
            onKeyDown={e => (e.key === 'Enter' ? startResearch() : null)}
          />
          <button
            onClick={startResearch}
            disabled={loading || !companyName.trim()}
            className={classNames(
              'px-4 py-3 rounded-lg font-medium transition-colors',
              loading ? 'bg-blue-300 text-white' : 'bg-blue-600 text-white hover:bg-blue-700'
            )}
          >
            {loading ? 'Working…' : 'Start Research'}
          </button>
        </div>

        {error && <div className="mt-3 text-sm text-red-600">{error}</div>}

        {/* Results */}
        {researchData && (
          <div className="mt-8">
            {/* Toolbar */}
            <div className="flex items-center gap-2 mb-4">
              {['overview', 'tech', 'signals', 'talking-points', 'deep-dive'].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={classNames(
                    'px-4 py-2 rounded-lg font-medium transition-colors',
                    activeTab === tab ? 'bg-gray-900 text-white' : 'bg-white text-gray-800 border'
                  )}
                >
                  {tab.replace('-', ' ')}
                </button>
              ))}

              <div className="flex-1" />
              <button
                onClick={runDeepDive}
                className="px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition-colors"
              >
                Deep Dive
              </button>
              <button
                onClick={exportReport}
                className="px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 flex items-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                Export
              </button>
              <button
                onClick={clearCache}
                className="px-4 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors"
              >
                Clear Cache
              </button>
            </div>

            {/* Cards */}
            <div className="bg-white border rounded-xl p-5 space-y-4">
              {activeTab === 'overview' && (
                <div className="space-y-2">
                  <div className="text-lg font-semibold">Company</div>
                  <div className="text-sm text-gray-700">
                    <b>{researchData?.company?.name}</b>
                    {researchData?.company?.domain ? ` — ${researchData.company.domain}` : ''}
                  </div>
                  {researchData?.company?.snippet && (
                    <div className="text-sm text-gray-700">{researchData.company.snippet}</div>
                  )}
                  {researchData?.metadata?.cached && (
                    <div className="text-xs text-gray-500">
                      (cached • {new Date(researchData.metadata.cache_timestamp).toLocaleString()})
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'tech' && (
                <div className="space-y-3">
                  <div className="text-lg font-semibold">Technology</div>
                  <div className="text-sm">
                    <b>ERP:</b> {researchData?.currentTech?.erp || 'Unknown'}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(researchData?.currentTech?.indicators || []).map((indicator, idx) => (
                      <div key={idx} className="border rounded-lg p-3">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-medium">{indicator.source || 'source'}</span>
                          <span
                            className={classNames(
                              'text-xs px-2 py-0.5 rounded',
                              indicator.confidence === 'High' && 'bg-green-100 text-green-800',
                              indicator.confidence === 'Medium' && 'bg-yellow-100 text-yellow-800',
                              indicator.confidence !== 'High' &&
                                indicator.confidence !== 'Medium' &&
                                'bg-gray-100 text-gray-800'
                            )}
                          >
                            {indicator.confidence || '—'} Confidence
                          </span>
                        </div>
                        {indicator.text && (
                          <div className="text-sm text-gray-700 italic">"{indicator.text}"</div>
                        )}
                        {indicator.url && (
                          <div className="text-xs mt-1">
                            <a
                              className="text-blue-600 hover:underline"
                              href={indicator.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Source ↗
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'signals' && (
                <div className="space-y-2">
                  <div className="text-lg font-semibold">Growth Signals</div>
                  <ul className="list-disc ml-5 text-sm">
                    {(researchData?.growthSignals || []).map((s, i) => {
                      // Handle both string or object cases
                      const signal = typeof s === 'string' ? { title: s } : s;
                      return (
                        <li key={i}>
                          {signal.title}
                          {signal.url && (
                            <>
                              {' '}
                              <a
                                className="text-blue-600 hover:underline"
                                href={signal.url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                source
                              </a>
                              {signal.source && (
                                <span className="text-gray-500 text-xs ml-1">
                                  ({signal.source}{signal.date ? ` • ${signal.date}` : ''})
                                </span>
                              )}
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  <div className="text-lg font-semibold mt-4">Potential Pain Points</div>
                  <ul className="list-disc ml-5 text-sm">
                    {(researchData?.painPoints || []).map((p, i) => (
                      <li key={i}>
                        {p.point}
                        {p.url && (
                          <>
                            {' '}
                            <a
                              className="text-blue-600 hover:underline"
                              href={p.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              source
                            </a>
                            {p.source && (
                              <span className="text-gray-500 text-xs ml-1">
                                ({p.source}{p.date ? ` • ${p.date}` : ''})
                              </span>
                            )}
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {activeTab === 'talking-points' && (
                <div className="space-y-2">
                  <div className="text-lg font-semibold">Talking Points</div>
                  <ol className="list-decimal ml-5 text-sm space-y-1">
                    {(researchData?.talkingPoints || []).map((p, i) => <li key={i}>{p}</li>)}
                  </ol>
                </div>
              )}

              {activeTab === 'deep-dive' && (
                <div className="space-y-4">
                  {!researchData?.deepDive ? (
                    <div className="text-sm text-gray-600">
                      Click “Deep Dive” to run an AI-assisted synthesis from live sources.
                    </div>
                  ) : (
                    <>
                      <div className="border border-gray-200 rounded-lg p-4">
                        <h3 className="font-bold text-lg mb-2">Analysis</h3>
                        <pre className="whitespace-pre-wrap text-sm text-gray-800">
                          {researchData.deepDive.ai_analysis}
                        </pre>
                      </div>
                      <div className="border border-gray-200 rounded-lg p-4">
                        <h3 className="font-bold text-lg mb-2">Citations</h3>
                        <ul className="list-disc ml-5 space-y-1 text-sm">
                          {(researchData.deepDive.sources || []).map((s, i) => (
                            <li key={i}>
                              <a className="text-blue-600 hover:underline" href={s.url} target="_blank" rel="noreferrer">
                                {s.title || s.url}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
