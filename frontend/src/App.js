import React, { useState } from 'react';
import { Search, Building2, TrendingUp, Users, DollarSign, Briefcase, ExternalLink, FileText, Download } from 'lucide-react';

const PreSalesResearch = () => {
  const [companyName, setCompanyName] = useState('');
  const [companyUrl, setCompanyUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [researchData, setResearchData] = useState(null);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');

  const conductResearch = async () => {
    if (!companyName.trim()) {
      setError('Please enter a company name');
      return;
    }

    setLoading(true);
    setError(null);
    
    try {
      const response = await fetch('http://localhost:3000/api/research/company', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          companyName: companyName.trim(),
          companyUrl: companyUrl.trim() || undefined
        })
      });
      
      if (!response.ok) {
        throw new Error(`API returned ${response.status}`);
      }
      
      const data = await response.json();
      console.log('Research data:', data);
      setResearchData(data);
      setActiveTab('overview');
    } catch (err) {
      console.error('Research failed:', err);
      setError(`Research failed: ${err.message}. Make sure backend is running on port 3000.`);
    } finally {
      setLoading(false);
    }
  };

  const exportReport = () => {
    if (researchData) {
      const dataStr = JSON.stringify(researchData, null, 2);
      const dataBlob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(dataBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${companyName.replace(/\s+/g, '-')}-research.json`;
      link.click();
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto p-6 bg-gray-50 min-h-screen">
      <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
        <div className="flex items-center gap-3 mb-6">
          <Briefcase className="w-8 h-8 text-blue-600" />
          <h1 className="text-3xl font-bold text-gray-800">Pre-Sales Research Assistant</h1>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Company Name *
            </label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g., Microsoft"
              disabled={loading}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Company Website (optional but recommended)
            </label>
            <input
              type="url"
              value={companyUrl}
              onChange={(e) => setCompanyUrl(e.target.value)}
              placeholder="e.g., https://www.microsoft.com"
              disabled={loading}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100"
            />
          </div>
        </div>
        
        {companyUrl && (
          <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
            💡 Using website URL will improve accuracy and filter out irrelevant results
          </div>
        )}
        
        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
            {error}
          </div>
        )}
        
        <button
          onClick={conductResearch}
          disabled={!companyName.trim() || loading}
          className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors"
        >
          {loading ? (
            <>
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              Researching... (15-30 seconds)
            </>
          ) : (
            <>
              <Search className="w-5 h-5" />
              Start Research
            </>
          )}
        </button>
      </div>

      {researchData && (
        <div className="bg-white rounded-lg shadow-lg overflow-hidden">
          <div className="border-b border-gray-200">
            <div className="flex gap-1 p-2 flex-wrap">
              {['overview', 'tech', 'signals', 'talking-points'].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                    activeTab === tab
                      ? 'bg-blue-600 text-white'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {tab.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                </button>
              ))}
              <button
                onClick={exportReport}
                className="ml-auto px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 flex items-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                Export
              </button>
            </div>
          </div>

          <div className="p-6">
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <Building2 className="w-5 h-5 text-blue-600" />
                      <h3 className="font-bold text-lg">Company Profile</h3>
                    </div>
                    <div className="space-y-2 text-sm">
                      <div><span className="font-medium">Name:</span> {researchData.company?.name || companyName}</div>
                      {researchData.company?.website && (
                        <div>
                          <span className="font-medium">Website:</span>{' '}
                          <a href={researchData.company.website} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
                            {researchData.company.website}
                          </a>
                        </div>
                      )}
                      {researchData.company?.sources && researchData.company.sources.length > 0 && (
                        <div className="mt-3">
                          <span className="font-medium">Sources:</span>
                          <ul className="mt-1 space-y-1">
                            {researchData.company.sources.slice(0, 3).map((source, idx) => (
                              <li key={idx} className="text-xs text-blue-600 hover:underline">
                                <a href={source.url} target="_blank" rel="noopener noreferrer">
                                  {source.title || source.url}
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <DollarSign className="w-5 h-5 text-green-600" />
                      <h3 className="font-bold text-lg">Tech Stack</h3>
                    </div>
                    <div className="text-sm">
                      <div className="text-2xl font-bold text-blue-900 mb-2">
                        {researchData.currentTech?.erp || 'Unknown'}
                      </div>
                      {researchData.currentTech?.confidence_score && (
                        <div className="text-xs text-gray-600">
                          Confidence: {researchData.currentTech.confidence_score} mentions
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {researchData.recentNews && researchData.recentNews.length > 0 && (
                  <div className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <FileText className="w-5 h-5 text-green-600" />
                      <h3 className="font-bold text-lg">Recent News & Activity</h3>
                    </div>
                    <div className="space-y-2">
                      {researchData.recentNews.slice(0, 5).map((news, idx) => (
                        <div key={idx} className="flex items-start gap-2 p-2 hover:bg-gray-50 rounded">
                          <div className="flex-1">
                            <div className="font-medium text-sm">{news.headline}</div>
                            <div className="text-xs text-gray-500">{news.source} • {news.date}</div>
                          </div>
                          {news.url && (
                            <a href={news.url} target="_blank" rel="noopener noreferrer">
                              <ExternalLink className="w-4 h-4 text-gray-400 hover:text-blue-600" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {researchData.painPoints && researchData.painPoints.length > 0 && (
                  <div className="border border-orange-200 bg-orange-50 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <TrendingUp className="w-5 h-5 text-orange-600" />
                      <h3 className="font-bold text-lg">Pain Points Identified</h3>
                    </div>
                    <div className="space-y-2">
                      {researchData.painPoints.map((pain, idx) => (
                        <div key={idx} className="text-sm">
                          <div className="font-medium">• {pain.point}</div>
                          {pain.source && (
                            <div className="text-xs text-gray-600 ml-3">Source: {pain.source} ({pain.date || 'Recent'})</div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'tech' && (
              <div className="space-y-4">
                <div className="border border-gray-200 rounded-lg p-4">
                  <h3 className="font-bold text-lg mb-3">Current ERP System</h3>
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                    <div className="text-2xl font-bold text-blue-900">
                      {researchData.currentTech?.erp || 'Unknown'}
                    </div>
                    {researchData.currentTech?.confidence_score > 0 && (
                      <div className="text-sm text-gray-600 mt-1">
                        {researchData.currentTech.confidence_score} mentions found
                      </div>
                    )}
                  </div>
                  {researchData.currentTech?.indicators && researchData.currentTech.indicators.length > 0 && (
                    <>
                      <h4 className="font-medium mb-2">Evidence & Indicators:</h4>
                      <div className="space-y-3">
                        {researchData.currentTech.indicators.map((indicator, idx) => (
                          <div key={idx} className="border-l-4 border-blue-500 pl-4">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-sm font-medium">{indicator.source}</span>
                              <span className={`text-xs px-2 py-1 rounded ${
                                indicator.confidence === 'High' ? 'bg-green-100 text-green-800' :
                                indicator.confidence === 'Medium' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {indicator.confidence} Confidence
                              </span>
                            </div>
                            <div className="text-sm text-gray-700 italic">"{indicator.text}"</div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'signals' && (
              <div className="space-y-4">
                <div className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <DollarSign className="w-5 h-5 text-green-600" />
                    <h3 className="font-bold text-lg">Growth Signals</h3>
                  </div>
                  {researchData.growthSignals && researchData.growthSignals.length > 0 ? (
                    <div className="space-y-2">
                      {researchData.growthSignals.map((signal, idx) => (
                        <div key={idx} className="flex items-start gap-2">
                          <div className="w-2 h-2 bg-green-500 rounded-full mt-2"></div>
                          <div className="text-sm">{signal}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-sm text-gray-500">No growth signals found</div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'talking-points' && (
              <div className="space-y-4">
                <div className="bg-gradient-to-r from-blue-50 to-purple-50 border border-blue-200 rounded-lg p-6">
                  <h3 className="font-bold text-xl mb-4 text-blue-900">Sales Talking Points</h3>
                  {researchData.talkingPoints && researchData.talkingPoints.length > 0 ? (
                    <div className="space-y-4">
                      {researchData.talkingPoints.map((point, idx) => (
                        <div key={idx} className="bg-white rounded-lg p-4 shadow-sm">
                          <div className="flex items-start gap-3">
                            <div className="bg-blue-600 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold flex-shrink-0">
                              {idx + 1}
                            </div>
                            <div className="text-gray-800">{point}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-gray-600">No talking points generated</div>
                  )}
                </div>
                
                {researchData.metadata && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                    <div className="font-medium text-yellow-900 mb-2">💡 Research Info:</div>
                    <ul className="text-sm text-yellow-800 space-y-1">
                      <li>• Researched: {new Date(researchData.metadata.researched_at).toLocaleString()}</li>
                      <li>• Time: {researchData.metadata.research_time_ms}ms</li>
                      <li>• Cached: {researchData.metadata.cached ? 'Yes' : 'No'}</li>
                      {researchData.metadata.used_url && (
                        <li>• Used URL filtering: Yes ✅</li>
                      )}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {!researchData && !loading && (
        <div className="bg-white rounded-lg shadow-lg p-12 text-center">
          <Search className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-xl font-medium text-gray-600 mb-2">Ready to Research</h3>
          <p className="text-gray-500">Enter a company name above to generate your pre-sales intelligence report</p>
        </div>
      )}
    </div>
  );
};

export default PreSalesResearch;