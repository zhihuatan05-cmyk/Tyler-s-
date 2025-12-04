import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { GoogleGenAI } from "@google/genai";

// --- Types ---
interface Product {
  id: string;
  url: string;
  title: string;
  imageUrl: string;
  timestamp: number;
}

// --- Icons (SVG) ---
const IconPlus = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14M12 5v14" />
  </svg>
);

const IconTrash = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
  </svg>
);

// --- Gemini Helper ---
const collectProductData = async (url: string): Promise<{ title: string; imageUrl: string }> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  // We use googleSearch to find info about the URL.
  // This helps bypass some client-side scraping limitations by letting Google's backend do the discovery.
  const model = 'gemini-2.5-flash';
  
  const prompt = `
    I am a cross-border e-commerce seller.
    I need to extract product information for my selection library.
    
    Please analyze this product URL: ${url}
    
    Task:
    1. Identify the full Product Title. If the title is not in Simplified Chinese, translate it to Simplified Chinese and append it to the original title (e.g., "Original Title (中文标题)").
    2. Find the most representative Product Image URL (high quality if possible).
    
    Output Format (Strict Text):
    Title: <The Product Title>
    Image: <The Image URL>
    
    If you cannot find the exact image from the specific URL, search for the product details inferred from the URL string and provide the best match.
  `;

  try {
    const response = await ai.models.generateContent({
      model: model,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const text = response.text || '';
    
    // Simple parsing logic
    const titleMatch = text.match(/Title:\s*(.+)/i);
    const imageMatch = text.match(/Image:\s*(.+)/i);

    let title = titleMatch ? titleMatch[1].trim() : '';
    let imageUrl = imageMatch ? imageMatch[1].trim() : '';

    // Fallback: Clean up markdown links if Gemini returns them like [Image](url)
    if (imageUrl.includes('(') && imageUrl.includes(')')) {
      const match = imageUrl.match(/\((https?:\/\/[^)]+)\)/);
      if (match) imageUrl = match[1];
    }

    if (!title) title = "未命名商品 (Unknown Product)";
    if (!imageUrl) imageUrl = "https://placehold.co/400?text=No+Image";

    return { title, imageUrl };
  } catch (error) {
    console.error("Gemini Extraction Error:", error);
    throw new Error("无法自动采集，请检查链接或稍后重试。");
  }
};

// --- Components ---

const App = () => {
  const [urlInput, setUrlInput] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load from local storage on mount
  useEffect(() => {
    const saved = localStorage.getItem('crossBorderSelectionLib');
    if (saved) {
      try {
        setProducts(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse saved products");
      }
    }
  }, []);

  // Save to local storage whenever products change
  useEffect(() => {
    localStorage.setItem('crossBorderSelectionLib', JSON.stringify(products));
  }, [products]);

  const handleCollect = async () => {
    if (!urlInput.trim()) return;
    
    setLoading(true);
    setError(null);

    try {
      // 1. Collect Data via Gemini
      const data = await collectProductData(urlInput);
      
      // 2. Add to list
      const newProduct: Product = {
        id: Date.now().toString(),
        url: urlInput,
        title: data.title,
        imageUrl: data.imageUrl,
        timestamp: Date.now(),
      };

      setProducts(prev => [newProduct, ...prev]);
      setUrlInput(''); // Clear input on success
    } catch (err) {
      setError("采集失败，可能无法访问该链接或需要手动输入。");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.preventDefault(); // Prevent opening the link
    e.stopPropagation();
    if (confirm('确定要删除这个商品吗？')) {
      setProducts(prev => prev.filter(p => p.id !== id));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleCollect();
    }
  };

  // Extract domain for display
  const getDomain = (url: string) => {
    try {
      return new URL(url).hostname.replace('www.', '');
    } catch {
      return 'external-link';
    }
  };

  return (
    <div className="container">
      {/* Header & Collector */}
      <header className="header">
        <h1>跨境选品意向库</h1>
        <p>Cross-Border Selection Library</p>
      </header>

      <div className="collector-box">
        <div className="input-group">
          <input 
            className="main-input"
            type="text" 
            placeholder="在此粘贴商品链接 (Shopee, Amazon, AliExpress...)" 
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={handleKeyDown}
          />
        </div>
        <button 
          className="btn-primary" 
          onClick={handleCollect}
          disabled={loading || !urlInput.trim()}
        >
          {loading ? '采集中...' : <><IconPlus /> 一键采集</>}
        </button>
      </div>

      {error && (
        <div style={{ textAlign: 'center', color: '#ef4444', marginTop: '-1rem' }}>
          {error}
        </div>
      )}

      {/* Product Grid */}
      {products.length === 0 ? (
        <div className="empty-state">
          <h3>暂无选品数据</h3>
          <p>粘贴链接并点击“一键采集”开始构建您的选品库</p>
        </div>
      ) : (
        <div className="grid">
          {products.map((product) => (
            <a 
              key={product.id} 
              href={product.url} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="card"
            >
              <div className="card-image-container">
                <img 
                  src={product.imageUrl} 
                  alt={product.title} 
                  className="card-image"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    // Fallback if image fails to load
                    (e.target as HTMLImageElement).src = 'https://placehold.co/400?text=Image+Error';
                  }}
                />
              </div>
              <div className="card-content">
                <h3 className="card-title" title={product.title}>{product.title}</h3>
                <span className="card-domain">{getDomain(product.url)}</span>
              </div>
              <button className="delete-btn" onClick={(e) => handleDelete(e, product.id)}>
                <IconTrash />
              </button>
            </a>
          ))}
        </div>
      )}

      {loading && (
        <div className="loading-overlay">
          <div>正在智能分析网页内容...</div>
        </div>
      )}
    </div>
  );
};

const root = createRoot(document.getElementById('root')!);
root.render(<App />);
