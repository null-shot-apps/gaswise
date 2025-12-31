'use client';

import { useEffect, useState, useCallback } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';

// Hardcoded ETH price as requested
const ETH_PRICE = 2970;

// Chain configurations
const CHAINS = [
  { id: 'eth', name: 'Ethereum', logo: '⟠', color: '#627EEA', apiName: 'eth' },
  { id: 'base', name: 'Base', logo: '🔵', color: '#0052FF', apiName: 'base' },
  { id: 'arb', name: 'Arbitrum', logo: '🔷', color: '#28A0F0', apiName: 'arb' },
  { id: 'opt', name: 'Optimism', logo: '🔴', color: '#FF0420', apiName: 'opt' },
  { id: 'poly', name: 'Polygon', logo: '🟣', color: '#8247E5', apiName: 'poly' },
];

// Transaction types for simulator
const TX_TYPES = [
  { label: 'Transfer', gas: 21000 },
  { label: 'Swap', gas: 180000 },
  { label: 'NFT Mint', gas: 400000 },
];

interface GasData {
  low: number;
  avg: number;
  fast: number;
  timestamp: number;
}

interface ChainGasData {
  [chainId: string]: GasData | null;
}

interface TrendData {
  timestamp: number;
  [chainId: string]: number;
}

export default function GasWise() {
  const [gasData, setGasData] = useState<ChainGasData>({});
  const [trendData, setTrendData] = useState<TrendData[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTxType, setSelectedTxType] = useState(0);
  const [bestPickMode, setBestPickMode] = useState<'cheapest' | 'fastest'>('cheapest');
  const [trendPeriod, setTrendPeriod] = useState<'1h' | '24h'>('24h');
  const [countdown, setCountdown] = useState(30);

  // Fetch gas data for a single chain
  const fetchChainGas = async (chain: typeof CHAINS[0]): Promise<GasData | null> => {
    try {
      const response = await fetch(`https://owlracle.info/${chain.apiName}/gas`);
      if (!response.ok) throw new Error('API error');
      
      const data: any = await response.json();
      
      // Owlracle returns speeds array with different gas prices
      const speeds = data.speeds || [];
      const low = speeds.find((s: any) => s.acceptance >= 0.9)?.gasPrice || speeds[0]?.gasPrice || 0;
      const avg = speeds.find((s: any) => s.acceptance >= 0.7)?.gasPrice || speeds[1]?.gasPrice || 0;
      const fast = speeds.find((s: any) => s.acceptance >= 0.5)?.gasPrice || speeds[2]?.gasPrice || 0;
      
      return {
        low: parseFloat(low),
        avg: parseFloat(avg),
        fast: parseFloat(fast),
        timestamp: Date.now(),
      };
    } catch (error) {
      console.error(`Error fetching ${chain.name} gas:`, error);
      return null;
    }
  };

  // Fetch all chains gas data
  const fetchAllGasData = useCallback(async () => {
    const results = await Promise.all(
      CHAINS.map(async (chain) => {
        const data = await fetchChainGas(chain);
        return { chainId: chain.id, data };
      })
    );

    setGasData((prev) => {
      const newData = { ...prev };
      results.forEach(({ chainId, data }) => {
        // Only update if we got valid data (error handling: keep current data)
        if (data) {
          newData[chainId] = data;
        }
      });
      return newData;
    });

    // Add to trend data
    const trendPoint: TrendData = { timestamp: Date.now() };
    results.forEach(({ chainId, data }) => {
      if (data) {
        trendPoint[chainId] = data.avg;
      }
    });
    
    setTrendData((prev) => {
      const updated = [...prev, trendPoint];
      // Keep last 24 hours of data (assuming 30s intervals = 2880 points)
      return updated.slice(-2880);
    });

    setLastUpdated(new Date());
    setIsLoading(false);
    setCountdown(30);
  }, []);

  // Initial fetch
  useEffect(() => {
    fetchAllGasData();
  }, [fetchAllGasData]);

  // Auto-refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      fetchAllGasData();
    }, 30000);

    return () => clearInterval(interval);
  }, [fetchAllGasData]);

  // Countdown timer
  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 30));
    }, 1000);

    return () => clearInterval(timer);
  }, [lastUpdated]);

  // Calculate USD cost for a transaction
  const calculateUsdCost = (gwei: number, gasUnits: number): number => {
    return (gwei * gasUnits * ETH_PRICE) / 1e9;
  };

  // Get best pick chain
  const getBestPick = (): string | null => {
    const txGas = TX_TYPES[selectedTxType].gas;
    let bestChain: string | null = null;
    let bestValue = Infinity;

    CHAINS.forEach((chain) => {
      const data = gasData[chain.id];
      if (!data) return;

      const value = bestPickMode === 'cheapest' 
        ? calculateUsdCost(data.low, txGas)
        : data.fast;

      if (value < bestValue) {
        bestValue = value;
        bestChain = chain.id;
      }
    });

    return bestChain;
  };

  const bestPick = getBestPick();

  // Filter trend data based on period
  const getFilteredTrendData = () => {
    const now = Date.now();
    const cutoff = trendPeriod === '1h' ? now - 3600000 : now - 86400000;
    return trendData.filter((d) => d.timestamp >= cutoff);
  };

  const filteredTrend = getFilteredTrendData();

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-gray-900 to-gray-950 text-white">
      <div className="container mx-auto px-4 py-8 max-w-7xl">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h1 className="text-4xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
                GasWise v2
              </h1>
              <p className="text-gray-400">Real-time multi-chain gas tracker</p>
            </div>
            
            <div className="flex items-center gap-4">
              {lastUpdated && (
                <div className="text-sm text-gray-400">
                  Updated {lastUpdated.toLocaleTimeString()} • Next in {countdown}s
                </div>
              )}
              <button
                onClick={fetchAllGasData}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors font-medium"
                disabled={isLoading}
              >
                {isLoading ? 'Refreshing...' : '🔄 Refresh'}
              </button>
            </div>
          </div>
        </div>

        {/* Transaction Simulator */}
        <div className="mb-8 p-6 bg-gray-800/50 rounded-xl border border-gray-700">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h2 className="text-xl font-semibold mb-2">Transaction Simulator</h2>
              <div className="flex gap-2">
                {TX_TYPES.map((tx, idx) => (
                  <button
                    key={idx}
                    onClick={() => setSelectedTxType(idx)}
                    className={`px-4 py-2 rounded-lg transition-colors ${
                      selectedTxType === idx
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                    }`}
                  >
                    {tx.label} ({(tx.gas / 1000).toFixed(0)}k gas)
                  </button>
                ))}
              </div>
            </div>
            
            <div>
              <h3 className="text-sm text-gray-400 mb-2">Best Pick Mode</h3>
              <div className="flex gap-2">
                <button
                  onClick={() => setBestPickMode('cheapest')}
                  className={`px-4 py-2 rounded-lg transition-colors ${
                    bestPickMode === 'cheapest'
                      ? 'bg-green-600 text-white'
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                >
                  💰 Cheapest
                </button>
                <button
                  onClick={() => setBestPickMode('fastest')}
                  className={`px-4 py-2 rounded-lg transition-colors ${
                    bestPickMode === 'fastest'
                      ? 'bg-orange-600 text-white'
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                >
                  ⚡ Fastest
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Chain Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
          {CHAINS.map((chain) => {
            const data = gasData[chain.id];
            const isBestPick = bestPick === chain.id;
            const txGas = TX_TYPES[selectedTxType].gas;

            return (
              <div
                key={chain.id}
                className={`relative p-6 rounded-xl border-2 transition-all ${
                  isBestPick
                    ? 'border-green-500 bg-green-950/30'
                    : 'border-gray-700 bg-gray-800/50'
                }`}
              >
                {isBestPick && (
                  <div className="absolute -top-3 left-4 px-3 py-1 bg-green-500 text-white text-xs font-bold rounded-full">
                    ⭐ BEST PICK
                  </div>
                )}

                <div className="flex items-center gap-3 mb-4">
                  <span className="text-4xl">{chain.logo}</span>
                  <div>
                    <h3 className="text-xl font-bold">{chain.name}</h3>
                    {data && (
                      <p className="text-sm text-gray-400">
                        Avg: {data.avg.toFixed(2)} Gwei
                      </p>
                    )}
                  </div>
                </div>

                {data ? (
                  <div className="space-y-3">
                    <div className="flex justify-between items-center p-3 bg-gray-900/50 rounded-lg">
                      <span className="text-green-400">🟢 Low</span>
                      <div className="text-right">
                        <div className="font-bold">{data.low.toFixed(2)} Gwei</div>
                        <div className="text-sm text-gray-400">
                          ${calculateUsdCost(data.low, txGas).toFixed(4)}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-between items-center p-3 bg-gray-900/50 rounded-lg">
                      <span className="text-yellow-400">🟡 Average</span>
                      <div className="text-right">
                        <div className="font-bold">{data.avg.toFixed(2)} Gwei</div>
                        <div className="text-sm text-gray-400">
                          ${calculateUsdCost(data.avg, txGas).toFixed(4)}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-between items-center p-3 bg-gray-900/50 rounded-lg">
                      <span className="text-red-400">🔴 Fast</span>
                      <div className="text-right">
                        <div className="font-bold">{data.fast.toFixed(2)} Gwei</div>
                        <div className="text-sm text-gray-400">
                          ${calculateUsdCost(data.fast, txGas).toFixed(4)}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    {isLoading ? 'Loading...' : 'No data available'}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Trend Chart */}
        <div className="p-6 bg-gray-800/50 rounded-xl border border-gray-700">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold">Gas Price Trends</h2>
            <div className="flex gap-2">
              <button
                onClick={() => setTrendPeriod('1h')}
                className={`px-4 py-2 rounded-lg transition-colors ${
                  trendPeriod === '1h'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                }`}
              >
                1 Hour
              </button>
              <button
                onClick={() => setTrendPeriod('24h')}
                className={`px-4 py-2 rounded-lg transition-colors ${
                  trendPeriod === '24h'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                }`}
              >
                24 Hours
              </button>
            </div>
          </div>

          {filteredTrend.length > 0 ? (
            <ResponsiveContainer width="100%" height={400}>
              <LineChart data={filteredTrend}>
                <XAxis
                  dataKey="timestamp"
                  tickFormatter={(ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  stroke="#6B7280"
                />
                <YAxis stroke="#6B7280" label={{ value: 'Gwei', angle: -90, position: 'insideLeft', fill: '#6B7280' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#1F2937', border: '1px solid #374151', borderRadius: '8px' }}
                  labelFormatter={(ts) => new Date(ts).toLocaleString()}
                  formatter={(value: number | undefined) => value !== undefined ? [`${value.toFixed(2)} Gwei`, ''] : ['', '']}
                />
                <Legend />
                {CHAINS.map((chain) => (
                  <Line
                    key={chain.id}
                    type="monotone"
                    dataKey={chain.id}
                    stroke={chain.color}
                    name={chain.name}
                    dot={false}
                    strokeWidth={2}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="text-center py-20 text-gray-500">
              Collecting trend data... Check back in a few minutes.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-8 text-center text-sm text-gray-500">
          <p>Data powered by Owlracle • ETH Price: ${ETH_PRICE.toLocaleString()}</p>
        </div>
      </div>
    </div>
  );
}


