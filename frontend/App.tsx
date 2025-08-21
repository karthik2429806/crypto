import React, { useState, useEffect, createContext, useContext } from "react";
import { Wallet, Plus, Shield, User, Coins, ArrowDownToLine, Loader2, Mail, LogIn } from "lucide-react";

// -------------------- Types --------------------
interface PetraWallet {
  connect(): Promise<{ address: string; publicKey: string }>;
  disconnect(): Promise<void>;
  isConnected(): Promise<boolean>;
  account(): Promise<{ address: string; publicKey: string }>;
  signAndSubmitTransaction(transaction: any): Promise<{ hash: string }>;
  signMessage(message: { message: string; nonce: string }): Promise<{ signature: string }>;
  network(): Promise<{ name: string; chainId: string; url: string }>;
}

interface WalletContextType {
  isConnected: boolean;
  account: { address: string; publicKey: string } | null;
  network: { name: string; chainId: string; url: string } | null;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  signTransaction: (transaction: any) => Promise<{ hash: string }>;
  signMessage: (message: string) => Promise<{ signature: string }>;
  isInstalled: boolean;
  isConnecting: boolean;
  transactions: Transaction[];
  addTransaction: (transaction: Omit<Transaction, 'id'>) => void;
  updateTransactionStatus: (txHash: string, status: 'pending' | 'completed' | 'failed') => void;
}

// Add transaction history types
interface Transaction {
  id: string;
  type: 'buy' | 'sell' | 'deposit' | 'withdraw';
  assetId: string;
  assetTitle: string;
  assetType: string;
  amount: number;
  priceApt: number;
  timestamp: number;
  txHash: string;
  status: 'pending' | 'completed' | 'failed';
}

declare global {
  interface Window {
    aptos?: PetraWallet;
  }
}

// -------------------- Context --------------------
const WalletContext = createContext<WalletContextType | null>(null);

export const useWallet = () => {
  const context = useContext(WalletContext);
  if (!context) throw new Error("useWallet must be used within WalletProvider");
  return context;
};

// -------------------- Wallet Provider --------------------
const WalletProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [account, setAccount] = useState<{ address: string; publicKey: string } | null>(null);
  const [network, setNetwork] = useState<{ name: string; chainId: string; url: string } | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  useEffect(() => {
    const checkPetra = () => {
      if (typeof window !== "undefined" && window.aptos) {
        setIsInstalled(true);
        checkConnection();
      } else {
        setIsInstalled(false);
      }
    };
    checkPetra();
    const timeout = setTimeout(checkPetra, 1000);
    return () => clearTimeout(timeout);
  }, []);

  const checkConnection = async () => {
    try {
      if (window.aptos) {
        const connected = await window.aptos.isConnected();
        if (connected) {
          const accountData = await window.aptos.account();
          const networkData = await window.aptos.network();
          setAccount(accountData);
          setNetwork(networkData);
          setIsConnected(true);
        }
      }
    } catch (e) {
      console.error("Error checking connection:", e);
    }
  };

  const connect = async () => {
    if (!window.aptos) {
      window.open("https://petra.app/", "_blank");
      throw new Error("Petra wallet not installed.");
    }
    setIsConnecting(true);
    try {
      await new Promise((res) => setTimeout(res, 2000)); // ⏳ Fake 2s loading
      const acc = await window.aptos.connect();
      const net = await window.aptos.network();
      setAccount(acc);
      setNetwork(net);
      setIsConnected(true);
    } finally {
      setIsConnecting(false);
    }
  };

  const disconnect = async () => {
    if (window.aptos) await window.aptos.disconnect();
    setAccount(null);
    setNetwork(null);
    setIsConnected(false);
  };

  const signTransaction = async (tx: any) => {
    if (!window.aptos || !isConnected) throw new Error("Wallet not connected");
    return await window.aptos.signAndSubmitTransaction(tx);
  };

  const signMessage = async (msg: string) => {
    if (!window.aptos || !isConnected) throw new Error("Wallet not connected");
    return await window.aptos.signMessage({ message: msg, nonce: Date.now().toString() });
  };

  const addTransaction = (transaction: Omit<Transaction, 'id'>) => {
    const newTransaction: Transaction = {
      ...transaction,
      id: `tx-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    };
    setTransactions(prev => [newTransaction, ...prev]);
  };

  const updateTransactionStatus = (txHash: string, status: 'pending' | 'completed' | 'failed') => {
    setTransactions(prev => prev.map(tx => 
      tx.txHash === txHash ? { ...tx, status } : tx
    ));
  };

  return (
    <WalletContext.Provider
      value={{
        isConnected,
        account,
        network,
        connect,
        disconnect,
        signTransaction,
        signMessage,
        isInstalled,
        isConnecting,
        transactions,
        addTransaction,
        updateTransactionStatus,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
};

// -------------------- Profile Section --------------------
const ProfileCard: React.FC = () => {
  const { account, isConnected, network } = useWallet();
  const [balance, setBalance] = useState<string>("0");

  useEffect(() => {
    const fetchBalance = async () => {
      if (account?.address) {
        try {
          const res = await fetch(
            `https://fullnode.mainnet.aptoslabs.com/v1/accounts/${account.address}/resource/0x1::coin::CoinStore<0x1::aptos_coin::AptosCoin>`
          );
          if (!res.ok) return;
          const data = await res.json();
          const raw = data.data.coin.value as string;
          setBalance((Number(raw) / 1e8).toFixed(4));
        } catch (err) {
          console.error("Failed to fetch balance", err);
        }
      }
    };
    fetchBalance();
  }, [account]);

  if (!isConnected || !account) return null;

  const shortAddr = account.address.slice(0, 6) + "..." + account.address.slice(-4);

  return (
    <div className="flex items-center gap-3 bg-secondary rounded-xl px-4 py-2 shadow-sm border">
      <div className="w-10 h-10 flex items-center justify-center rounded-full bg-gradient-to-r from-blue-500 to-purple-500 text-primary-foreground font-bold">
        {shortAddr.slice(2, 3).toUpperCase()}
      </div>
      <div>
        <div className="font-semibold text-primary">{shortAddr}</div>
        <div className="text-xs text-muted-foreground">
          {balance} APT {network && `• ${network.name}`}
        </div>
      </div>
    </div>
  );
};

// -------------------- Crypto Background Particles + Trading + P2P visuals --------------------
const CryptoBackground: React.FC = () => {
  // create arrays for particles/trading lines/stars
  const particles = Array.from({ length: 18 });
  const stars = Array.from({ length: 40 });
  const tradeLines = Array.from({ length: 6 });

  return (
    <div className="absolute inset-0 overflow-hidden z-0 pointer-events-none">
      {/* Embedded CSS for animations (kept inside component to avoid external files) */}
      <style>{`
        /* float used by particles */
        @keyframes float {
          0% { transform: translateY(0) translateX(0) rotate(0deg); opacity: 0.15;}
          50% { transform: translateY(-20px) translateX(8px) rotate(45deg); opacity: 0.25;}
          100% { transform: translateY(0) translateX(0) rotate(0deg); opacity: 0.15;}
        }
        @keyframes twinkle {
          0% { opacity: 0.05; transform: scale(0.9); }
          50% { opacity: 0.6; transform: scale(1.15); }
          100% { opacity: 0.05; transform: scale(0.9); }
        }
        @keyframes tradeMove {
          0% { transform: translateX(-110%); opacity: 0; }
          10% { opacity: 0.6; }
          50% { opacity: 1; transform: translateX(10%); }
          90% { opacity: 0.6; }
          100% { transform: translateX(110%); opacity: 0; }
        }
        .float { animation: float linear infinite; }
        .twinkle { animation: twinkle linear infinite; }
        .tradeLine { animation: tradeMove linear infinite; }
      `}</style>

      {/* soft gradient overlay for trading theme */}
      <div className="absolute inset-0 bg-gradient-to-br from-transparent via-blue-800/10 to-purple-900/5 mix-blend-screen" />

      {/* Crypto particles (floating blobs) */}
      {particles.map((_, i) => {
        const size = Math.random() * 14 + 6;
        const top = Math.random() * 100;
        const left = Math.random() * 100;
        const dur = Math.random() * 12 + 10;
        const delay = Math.random() * 6;
        return (
          <div
            key={`p-${i}`}
            className="absolute rounded-full opacity-20"
            style={{
              width: `${size}px`,
              height: `${size}px`,
              top: `${top}%`,
              left: `${left}%`,
              background: `linear-gradient(135deg, rgba(59,130,246,0.7), rgba(139,92,246,0.7))`,
              animationDuration: `${dur}s`,
              animationDelay: `${delay}s`,
              animationName: "float",
            }}
          />
        );
      })}

      {/* Stars (twinkling) */}
      {stars.map((_, i) => {
        const top = Math.random() * 100;
        const left = Math.random() * 100;
        const dur = Math.random() * 6 + 4;
        const delay = Math.random() * 6;
        const size = Math.random() * 3 + 1;
        return (
          <div
            key={`s-${i}`}
            className="absolute rounded-full bg-white twinkle"
            style={{
              width: `${size}px`,
              height: `${size}px`,
              top: `${top}%`,
              left: `${left}%`,
              opacity: 0.08,
              animationDuration: `${dur}s`,
              animationDelay: `${delay}s`,
            }}
          />
        );
      })}

      {/* Trading lines (simulate market movement / peer-to-peer lanes) */}
      {tradeLines.map((_, i) => {
        const top = 10 + i * 12;
        const height = 2 + (i % 2);
        const dur = 8 + i * 3;
        const delay = i * 1.2;
        return (
          <div
            key={`t-${i}`}
            className="absolute tradeLine"
            style={{
              top: `${top}%`,
              left: "-120%",
              width: "200%",
              height: `${height}px`,
              background:
                i % 2 === 0
                  ? "linear-gradient(90deg, rgba(59,130,246,0.0), rgba(59,130,246,0.18), rgba(59,130,246,0.0))"
                  : "linear-gradient(90deg, rgba(139,92,246,0.0), rgba(139,92,246,0.16), rgba(139,92,246,0.0))",
              filter: "blur(6px)",
              animationDuration: `${dur}s`,
              animationDelay: `${delay}s`,
            }}
          />
        );
      })}

      {/* subtle network nodes to hint peer-to-peer */}
      <svg className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none">
        {/* lines connecting small nodes */}
        <g stroke="rgba(255,255,255,0.03)" strokeWidth="1">
          <line x1="5%" y1="80%" x2="25%" y2="60%" />
          <line x1="25%" y1="60%" x2="50%" y2="70%" />
          <line x1="50%" y1="70%" x2="75%" y2="50%" />
          <line x1="75%" y1="50%" x2="90%" y2="65%" />
        </g>
        <g fill="rgba(255,255,255,0.04)">
          <circle cx="5%" cy="80%" r="2" />
          <circle cx="25%" cy="60%" r="2.5" />
          <circle cx="50%" cy="70%" r="2" />
          <circle cx="75%" cy="50%" r="2.5" />
          <circle cx="90%" cy="65%" r="2" />
        </g>
      </svg>
    </div>
  );
};

// -------------------- Centered Gradient Moving Trading Graph --------------------
const CenterGraphBackground: React.FC = () => {
  const width = 1400;
  const height = 420;
  const path = React.useMemo(() => {
    const points: string[] = [];
    const steps = 240;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * width;
      const y =
        height / 2 +
        Math.sin(i / 3) * 60 +
        Math.cos(i / 7) * 28 +
        Math.sin(i / 13) * 16;
      points.push(`${x},${y}`);
    }
    return points.join(" ");
  }, []);

  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden>
      <style>{`
        @keyframes slideGraph { from { transform: translateX(0); } to { transform: translateX(-700px); } }
        .graph-scroll { animation: slideGraph 14s linear infinite; }
      `}</style>
      <div className="relative w-full max-w-6xl">
        <div className="absolute -inset-10 bg-gradient-to-br from-blue-600/15 via-indigo-600/10 to-purple-600/15 blur-3xl rounded-[48px]" />
        <svg width={width} height={height} className="mx-auto block graph-scroll">
          <defs>
            <linearGradient id="g1" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="50%" stopColor="#8b5cf6" />
              <stop offset="100%" stopColor="#22d3ee" />
            </linearGradient>
            <filter id="wideGlow">
              <feGaussianBlur stdDeviation="8" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {/* broad, big trading lines */}
          <polyline points={path} fill="none" stroke="url(#g1)" strokeWidth={16} filter="url(#wideGlow)" strokeLinecap="round" />
          <polyline transform="translate(700,0)" points={path} fill="none" stroke="url(#g1)" strokeWidth={16} filter="url(#wideGlow)" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
};

// trading card demo removed

// -------------------- Falling Crypto Bubbles --------------------
const FallingBubbles: React.FC = () => {
  const bubbles = Array.from({ length: 22 });
  const symbols = ["BTC", "ETH", "APT", "SOL", "ADA", "DOGE", "USDC", "XRP", "BNB", "DOT"];
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
      <style>{`
        @keyframes fallDown {
          0% { transform: translateY(-120%) translateX(0) scale(0.9); opacity: 0; }
          10% { opacity: 0.6; }
          50% { opacity: 0.9; }
          100% { transform: translateY(120%) translateX(0) scale(1.05); opacity: 0; }
        }
      `}</style>
      {bubbles.map((_, i) => {
        const left = Math.random() * 100;
        const size = 36 + Math.random() * 44; // 36 - 80px
        const dur = 10 + Math.random() * 14; // 10 - 24s
        const delay = Math.random() * 8;
        const blur = Math.random() > 0.6 ? 2 : 0;
        const sym = symbols[i % symbols.length];
        return (
          <div
            key={`bubble-${i}`}
            className="absolute rounded-full flex items-center justify-center text-xs font-bold text-white/90"
            style={{
              left: `${left}%`,
              top: `-10%`,
              width: `${size}px`,
              height: `${size}px`,
              animation: `fallDown ${dur}s linear ${delay}s infinite`,
              filter: `blur(${blur}px)`,
              background:
                "radial-gradient(circle at 30% 30%, rgba(255,255,255,0.35), rgba(59,130,246,0.6) 45%, rgba(139,92,246,0.7))",
              boxShadow: "0 10px 25px rgba(0,0,0,0.25), inset 0 2px 10px rgba(255,255,255,0.25)",
            }}
          >
            <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">{sym}</span>
          </div>
        );
      })}
    </div>
  );
};

// -------------------- 3D Gradient Hero (Main Page) --------------------
const Hero3D: React.FC = () => {
  return (
    <div className="relative z-10">
      <div className="relative mx-auto max-w-5xl rounded-3xl p-10 overflow-hidden border bg-gradient-to-br from-blue-600/30 via-purple-600/20 to-indigo-700/30 backdrop-blur-md shadow-2xl">
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-gradient-to-br from-blue-500 to-purple-500 rounded-full blur-3xl opacity-40" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-gradient-to-br from-indigo-500 to-cyan-500 rounded-full blur-3xl opacity-30" />
        <div className="relative">
          <div className="grid md:grid-cols-2 gap-8 items-center">
            <div>
              <h1 className="text-4xl md:text-5xl font-extrabold text-primary">Immersive Crypto Marketplace</h1>
              <p className="mt-4 text-secondary-foreground">Trade NFTs and tokens securely with a smooth, animated experience.</p>
            </div>
            <div className="flex justify-center">
              <div className="group perspective-1000 w-72 h-48">
                <div className="relative w-full h-full transform transition-transform duration-700 [transform-style:preserve-3d] group-hover:[transform:rotateY(20deg)_rotateX(8deg)]">
                  <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-blue-500/80 to-purple-600/80 border border-white/10 shadow-2xl flex items-center justify-center text-primary-foreground text-xl font-bold">
                    3D Market Card
                    <div className="absolute inset-0 bg-[url('https://assets.codepen.io/13471/dots.png')] opacity-10 rounded-2xl" />
                  </div>
                  <div className="absolute -bottom-6 left-6 right-6 h-6 bg-black/40 blur-xl rounded-full" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// -------------------- Explore / NFT UI --------------------
type NFTItem = {
  id: string;
  title: string;
  image: string;
  seller: string;
  priceApt: number;
  assetType: string;
  expiryTs?: number;
  sold?: boolean;
};

const mockNFTs: NFTItem[] = [
  {
    id: "nft-1",
    title: "Aptos OG #1",
    image: "https://placehold.co/300x200/6b46c1/fff.png?text=Aptos+OG+%231",
    seller: "0xaaaa1111bbbb2222cccc3333dddd4444",
    priceApt: 1.25,
    assetType: "NFT",
  },
  {
    id: "nft-2",
    title: "Aurora Clip",
    image: "https://placehold.co/300x200/3b82f6/fff.png?text=Aurora+Clip",
    seller: "0x1111aaaa2222bbbb3333cccc4444dddd",
    priceApt: 0.75,
    assetType: "NFT",
  },
  {
    id: "nft-3",
    title: "Pixel Sword",
    image: "https://placehold.co/300x200/06b6d4/fff.png?text=Pixel+Sword",
    seller: "0x9999aaaa8888bbbb7777cccc6666dddd",
    priceApt: 0.35,
    assetType: "Fungible-Asset",
  },
];

// -------------------- Explore Page (3D + NFTs + Create) --------------------
const CreateNFTModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onCreate: (nft: Omit<NFTItem, "id">) => void;
}> = ({ open, onClose, onCreate }) => {
  const [title, setTitle] = useState("");
  const [image, setImage] = useState("https://placehold.co/300x200/0ea5e9/fff.png?text=New+NFT");
  const [price, setPrice] = useState("0.25");
  const [assetType, setAssetType] = useState("NFT");
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-popover p-6 rounded-2xl w-96 shadow-2xl border">
        <h3 className="text-lg font-semibold mb-4">Create NFT</h3>
        <div className="space-y-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="w-full p-2 rounded border bg-background text-primary" />
          <input value={image} onChange={(e) => setImage(e.target.value)} placeholder="Image URL" className="w-full p-2 rounded border bg-background text-primary" />
          <div className="flex gap-2">
            <select value={assetType} onChange={(e) => setAssetType(e.target.value)} className="flex-1 p-2 rounded border bg-background text-primary">
              <option value="NFT">NFT</option>
              <option value="Fungible-Asset">Fungible Asset</option>
              <option value="Token">Token</option>
            </select>
            <input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price (APT)" className="w-32 p-2 rounded border bg-background text-primary" />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => { onCreate({ title: title || "New NFT", image, seller: "you", priceApt: Number(price) || 0, assetType }); onClose(); }}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2 rounded-lg"
            >
              Create
            </button>
            <button onClick={onClose} className="flex-1 bg-red-600 hover:bg-red-700 text-white py-2 rounded-lg">Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );
};

const ExplorePage: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { isConnected, account, signTransaction, addTransaction, updateTransactionStatus } = useWallet();
  const [nfts, setNfts] = useState<NFTItem[]>(mockNFTs);
  const [openCreate, setOpenCreate] = useState(false);

  const handleBuy = async (nft: NFTItem) => {
    if (!isConnected || !account) {
      alert("Please connect your Petra wallet first.");
      return;
    }

    try {
      // Create a transaction to transfer APT to the seller
      const amountToSend = (nft.priceApt * 1e8).toString(); // Convert to smallest unit
      const tx = {
        type: "entry_function_payload",
        function: "0x1::coin::transfer",
        arguments: [nft.seller, amountToSend],
        type_arguments: ["0x1::aptos_coin::AptosCoin"],
      };

      // This will prompt Petra wallet for approval
      const result = await signTransaction(tx);

      // Record the buy transaction
      addTransaction({
        type: 'buy',
        assetId: nft.id,
        assetTitle: nft.title,
        assetType: nft.assetType,
        amount: 1,
        priceApt: nft.priceApt,
        timestamp: Date.now(),
        txHash: result.hash,
        status: 'pending'
      });

      // Update transaction status after a delay to simulate blockchain confirmation
      setTimeout(() => {
        updateTransactionStatus(result.hash, 'completed');
      }, 3000);

      // Mark NFT as sold
      setNfts((prev) => prev.map((x) => x.id === nft.id ? { ...x, sold: true } : x));
      
      alert(`Purchase successful! Transaction hash: ${result.hash}`);
    } catch (error) {
      console.error("Buy transaction failed:", error);
      alert("Transaction failed or was rejected by wallet.");
    }
  };

  const handleSell = async (nft: NFTItem) => {
    if (!isConnected || !account) {
      alert("Please connect your Petra wallet first.");
      return;
    }

    try {
      // For selling, we'll create a listing transaction
      // This is a simplified version - in a real app, you'd create a listing on the marketplace
      const message = `Create Sell Listing\nAsset: ${nft.title}\nType: ${nft.assetType}\nPrice: ${nft.priceApt} APT\nTimestamp: ${Date.now()}`;
      const result = await window.aptos!.signMessage({ message, nonce: Date.now().toString() });

      // Record the sell transaction
      addTransaction({
        type: 'sell',
        assetId: nft.id,
        assetTitle: nft.title,
        assetType: nft.assetType,
        amount: 1,
        priceApt: nft.priceApt,
        timestamp: Date.now(),
        txHash: result.signature,
        status: 'pending'
      });

      // Update transaction status after a delay
      setTimeout(() => {
        updateTransactionStatus(result.signature, 'completed');
      }, 3000);

      alert(`Sell listing created! Signature: ${result.signature.slice(0, 16)}...`);
    } catch (error) {
      console.error("Sell transaction failed:", error);
      alert("Transaction failed or was rejected by wallet.");
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden" style={{ backgroundColor: "#071027" }}>
      <CryptoBackground />
      <FallingBubbles />
      <div className="relative z-10 max-w-7xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <button onClick={onClose} className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg">Back</button>
            <h2 className="text-2xl font-bold text-white">Explore NFTs</h2>
          </div>
          <button onClick={() => setOpenCreate(true)} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg">Create NFT</button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {nfts.map((n) => (
            <div key={n.id} className="group perspective-1000">
              <div className="relative bg-gradient-to-br from-blue-500/20 to-purple-600/20 border border-white/10 rounded-2xl p-4 shadow-xl transition-transform duration-300 [transform-style:preserve-3d] group-hover:-rotate-y-6 group-hover:rotate-x-3 overflow-hidden">
                <img src={n.image} alt={n.title} className="w-full h-40 object-cover rounded-lg" />
                <div className="mt-3 flex items-start justify-between">
                  <div>
                    <h4 className="font-semibold text-white">{n.title}</h4>
                    <div className="text-xs text-blue-200">{n.assetType}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-blue-200">Price</div>
                    <div className="font-bold text-white">{n.priceApt} APT</div>
                  </div>
                </div>
                <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                  <button
                    disabled={n.sold}
                    onClick={() => handleBuy(n)}
                    className={`px-4 py-2 rounded-lg text-white transition-all duration-200 hover:scale-105 ${n.sold ? "bg-gray-500 cursor-not-allowed" : "bg-blue-600 hover:bg-blue-700 hover:shadow-lg"}`}
                  >
                    Buy
                  </button>
                  <button
                    disabled={n.sold}
                    onClick={() => handleSell(n)}
                    className={`px-4 py-2 rounded-lg text-white transition-all duration-200 hover:scale-105 ${n.sold ? "bg-gray-500 cursor-not-allowed" : "bg-purple-600 hover:bg-purple-700 hover:shadow-lg"}`}
                  >
                    Sell
                  </button>
                </div>
                <div className="absolute -bottom-3 left-8 right-8 h-6 bg-black/40 blur-xl rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <CreateNFTModal
        open={openCreate}
        onClose={() => setOpenCreate(false)}
        onCreate={(payload) => {
          const id = `nft-${Date.now()}`;
          setNfts((prev) => [{ id, ...payload }, ...prev]);
        }}
      />
    </div>
  );
};

// -------------------- BUY / CREATE LISTING MODALS (unchanged) --------------------
// buy modal demo removed

const CreateListingModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: { assetType: string; price: number; expiryTs?: number }) => Promise<void>;
}> = ({ open, onClose, onSubmit }) => {
  const [assetType, setAssetType] = useState("NFT");
  const [price, setPrice] = useState<string>("0.5");
  const [expiry, setExpiry] = useState<string>("");

  useEffect(() => {
    if (!open) {
      setAssetType("NFT");
      setPrice("0.5");
      setExpiry("");
    }
  }, [open]);

  if (!open) return null;

  const handle = async () => {
    const priceNum = Number(price) || 0;
    const expiryTs = expiry ? Math.floor(new Date(expiry).getTime() / 1000) : undefined;
    await onSubmit({ assetType, price: priceNum, expiryTs });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-popover p-6 rounded-2xl w-96 shadow-2xl">
        <h3 className="text-lg font-semibold mb-3">Create Listing</h3>
        <label className="block text-sm mb-1">Asset Type</label>
        <select value={assetType} onChange={(e) => setAssetType(e.target.value)} className="w-full mb-3 p-2 rounded border">
          <option value="NFT">NFT</option>
          <option value="Fungible-Asset">Fungible Asset</option>
          <option value="Token">Token</option>
        </select>
        <label className="block text-sm mb-1">Price (APT)</label>
        <input value={price} onChange={(e) => setPrice(e.target.value)} className="w-full mb-3 p-2 rounded border" />
        <label className="block text-sm mb-1">Expiry (optional)</label>
        <input type="datetime-local" value={expiry} onChange={(e) => setExpiry(e.target.value)} className="w-full mb-4 p-2 rounded border" />
        <div className="flex gap-2">
          <button onClick={handle} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2 rounded-lg">Create</button>
          <button onClick={onClose} className="flex-1 bg-red-600 hover:bg-red-700 text-white py-2 rounded-lg">Cancel</button>
        </div>
      </div>
    </div>
  );
};

// -------------------- TRADES PAGE --------------------
type TradeItem = {
  id: string;
  title: string;
  creator: string; // address
  assetType: string;
  amount: number; // quantity of asset (for fungible), or 1 for NFT
  priceApt: number;
  createdAt: number;
  filled?: boolean;
  expiryTs?: number;
};

const TradesPage: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { isConnected, account, signTransaction, addTransaction, updateTransactionStatus } = useWallet();
  const [trades, setTrades] = useState<TradeItem[]>([]);
  const [title, setTitle] = useState("");
  const [assetType, setAssetType] = useState("NFT");
  const [amount, setAmount] = useState<number>(1);
  const [price, setPrice] = useState<string>("0.5");
  const [expiry, setExpiry] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // UI decorations and small animation styles are embedded below
  useEffect(() => {
    // No more default trades - start with empty array
    setTrades([]);
  }, []);

  const createTrade = async () => {
    if (!isConnected || !account) {
      alert("Connect your Petra wallet first.");
      return;
    }
    setSubmitting(true);
    try {
      const expiryTs = expiry ? Math.floor(new Date(expiry).getTime() / 1000) : 0;
      // Sign a message instead of calling a non-existent entry function to avoid generic errors
      const message = `Create Trade\nTitle: ${title || `${assetType} Trade`}\nAsset: ${assetType}\nAmount: ${amount}\nPrice: ${price} APT\nExpiry: ${expiryTs}`;
      const res = await window.aptos!.signMessage({ message, nonce: Date.now().toString() });
      // On success show created trade in UI
      const newTrade: TradeItem = {
        id: `trade-${Date.now()}`,
        title: title || `${assetType} Trade`,
        creator: account!.address,
        assetType,
        amount,
        priceApt: Number(price),
        createdAt: Date.now(),
        expiryTs: expiryTs || undefined,
      };
      setTrades((prev) => [newTrade, ...prev]);
      // quick feedback
      alert(`Trade created. Signature: ${res.signature.slice(0, 16)}...`);
      // reset form
      setTitle("");
      setAssetType("NFT");
      setAmount(1);
      setPrice("0.5");
      setExpiry("");
    } catch (err) {
      console.error(err);
      alert("Failed to create trade or signature rejected.");
    } finally {
      setSubmitting(false);
    }
  };

  const performTradeAction = async (trade: TradeItem, action: "buy" | "sell") => {
    if (!isConnected || !account) {
      alert("Connect your Petra wallet first.");
      return;
    }
    try {
      // For demo purposes we simulate a transfer: buyer pays price to creator when clicking "Buy".
      // For "Sell", we also simulate a transfer (could be reverse or escrow release in a real contract).
      const recipient = trade.creator;
      const amountToSend = (trade.priceApt * 1e8).toString();
      const tx = {
        type: "entry_function_payload",
        function: "0x1::coin::transfer",
        arguments: [recipient, amountToSend],
        type_arguments: ["0x1::aptos_coin::AptosCoin"],
      };
      const res = await signTransaction(tx);
      
      // Record transaction in history
      addTransaction({
        type: action as 'buy' | 'sell',
        assetId: trade.id,
        assetTitle: trade.title,
        assetType: trade.assetType,
        amount: trade.amount,
        priceApt: trade.priceApt,
        timestamp: Date.now(),
        txHash: res.hash,
        status: 'pending'
      });

      // Update transaction status after a delay to simulate blockchain confirmation
      setTimeout(() => {
        updateTransactionStatus(res.hash, 'completed');
      }, 3000);

      // mark trade as filled in UI (simple simulation)
      setTrades((prev) => prev.map((t) => (t.id === trade.id ? { ...t, filled: true } : t)));
      alert(`${action.toUpperCase()} tx submitted: ${res.hash}`);
    } catch (err) {
      console.error(err);
      alert("Transaction failed or was rejected by wallet.");
    }
  };

  return (
    <div className="min-h-screen relative overflow-auto p-6" style={{ backgroundColor: "#071027" }}>
      <CryptoBackground />

      <style>{`
        .trades-root { color: #e6eef8; }
        .floating-trade {
          background: linear-gradient(135deg, rgba(12,40,80,0.5), rgba(92,19,184,0.28));
          border-radius: 12px;
          box-shadow: 0 12px 40px rgba(0,0,0,0.6);
          backdrop-filter: blur(6px);
          transition: transform 220ms ease, box-shadow 220ms ease;
        }
        .floating-trade:hover { transform: translateY(-6px) scale(1.01); box-shadow: 0 28px 60px rgba(0,0,0,0.7); }
        .pulse {
          animation: pulse 2.5s infinite;
        }
        @keyframes pulse {
          0% { transform: scale(1); opacity: 0.95; }
          50% { transform: scale(1.02); opacity: 1; }
          100% { transform: scale(1); opacity: 0.95; }
        }
      `}</style>

      <div className="trades-root relative z-10">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <button onClick={onClose} className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg">Back</button>
            <h2 className="text-2xl font-bold">Peer-to-Peer Trades</h2>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Create a trade — it will prompt Petra for approval.</p>
          </div>
        </div>

        {/* Create form */}
        <div className="mb-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 floating-trade">
            <h3 className="text-lg font-semibold mb-3">Create Trade</h3>
            <div className="space-y-3">
              <input
                placeholder="Trade title (optional)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full p-2 rounded border bg-background text-primary"
              />
              <div className="flex gap-2">
                <select value={assetType} onChange={(e) => setAssetType(e.target.value)} className="flex-1 p-2 rounded border bg-background text-primary">
                  <option value="NFT">NFT</option>
                  <option value="Fungible-Asset">Fungible Asset</option>
                  <option value="Token">Token</option>
                </select>
                <input type="number" min={1} value={amount} onChange={(e) => setAmount(Number(e.target.value) || 1)} className="w-28 p-2 rounded border bg-background text-primary" />
              </div>
              <input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price (APT)" className="w-full p-2 rounded border bg-background text-primary" />
              <input type="datetime-local" value={expiry} onChange={(e) => setExpiry(e.target.value)} className="w-full p-2 rounded border bg-background text-primary" />
              <div className="flex gap-2">
                <button
                  disabled={submitting}
                  onClick={createTrade}
                  className={`flex-1 py-2 rounded-lg text-white ${submitting ? "bg-blue-400" : "bg-blue-600 hover:bg-blue-700"}`}
                >
                  {submitting ? "Submitting..." : "Submit & Approve (Petra)"}
                </button>
                <button onClick={() => { setTitle(""); setAssetType("NFT"); setAmount(1); setPrice("0.5"); setExpiry(""); }} className="flex-1 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white">Cancel</button>
              </div>
            </div>
          </div>

          {/* Quick visual/trading summary card */}
          <div className="p-6 floating-trade pulse">
            <h3 className="text-lg font-semibold mb-3">Market Snapshot</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Active Trades</span><strong>{trades.length}</strong></div>
              <div className="flex justify-between"><span>Top Asset</span><strong>{trades[0]?.assetType || "—"}</strong></div>
              <div className="flex justify-between"><span>Avg Price (APT)</span><strong>{(trades.reduce((s, t) => s + t.priceApt, 0) / (trades.length || 1)).toFixed(4)}</strong></div>
            </div>
            <div className="mt-4">
              <button onClick={() => window.scrollTo({ top: 9999, behavior: "smooth" })} className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg">Jump to Trades</button>
            </div>
          </div>
        </div>

        {/* Trades list */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {trades.map((t) => (
            <div key={t.id} className={`p-4 floating-trade ${t.filled ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="font-semibold" style={{ color: "#e6eef8" }}>{t.title}</h4>
                  <div className="text-xs text-muted-foreground">By {t.creator.slice(0, 8)}...{t.creator.slice(-6)}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm text-muted-foreground">Type</div>
                  <div className="font-bold">{t.assetType}</div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <div>
                  <div className="text-xs text-muted-foreground">Amount</div>
                  <div className="font-semibold">{t.amount}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Price</div>
                  <div className="font-bold" style={{ color: "#000000" }}>{t.priceApt} APT</div>
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  disabled={t.filled}
                  onClick={() => performTradeAction(t, "buy")}
                  className={`flex-1 py-2 rounded-lg text-white ${t.filled ? "bg-gray-500" : "bg-blue-600 hover:bg-blue-700"}`}
                >
                  Buy
                </button>
                <button
                  disabled={t.filled}
                  onClick={() => performTradeAction(t, "sell")}
                  className={`flex-1 py-2 rounded-lg text-white ${t.filled ? "bg-gray-500" : "bg-purple-600 hover:bg-purple-700"}`}
                >
                  Sell
                </button>
              </div>
              <div className="mt-3 text-xs text-muted-foreground">
                {t.filled ? "Filled" : `Created ${new Date(t.createdAt).toLocaleString()}`} {t.expiryTs ? ` • Expires ${new Date(t.expiryTs * 1000).toLocaleString()}` : ""}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// -------------------- TRANSACTION HISTORY PAGE --------------------
const TransactionHistoryPage: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { transactions } = useWallet();
  const [activeTab, setActiveTab] = useState<'buy' | 'sell' | 'deposit' | 'withdraw'>('buy');

  const filteredTransactions = transactions.filter(tx => tx.type === activeTab);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'text-green-500';
      case 'pending': return 'text-yellow-500';
      case 'failed': return 'text-red-500';
      default: return 'text-gray-500';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return '✅';
      case 'pending': return '⏳';
      case 'failed': return '❌';
      default: return '❓';
    }
  };

  return (
    <div className="min-h-screen relative overflow-auto p-6" style={{ backgroundColor: "#071027" }}>
      <CryptoBackground />

      <style>{`
        .history-root { color: #e6eef8; }
        .history-card {
          background: linear-gradient(135deg, rgba(12,40,80,0.5), rgba(92,19,184,0.28));
          border-radius: 12px;
          box-shadow: 0 12px 40px rgba(0,0,0,0.6);
          backdrop-filter: blur(6px);
          transition: all 220ms ease;
          border: 1px solid rgba(255,255,255,0.1);
        }
        .history-card:hover { 
          transform: translateY(-4px) scale(1.02); 
          box-shadow: 0 20px 50px rgba(0,0,0,0.7);
          border-color: rgba(255,255,255,0.2);
          background: linear-gradient(135deg, rgba(12,40,80,0.6), rgba(92,19,184,0.35));
        }
        .tab-button {
          transition: all 200ms ease;
          position: relative;
          overflow: hidden;
          border: 1px solid transparent;
        }
        .tab-button::before {
          content: '';
          position: absolute;
          top: 0;
          left: -100%;
          width: 100%;
          height: 100%;
          background: linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent);
          transition: left 0.5s;
        }
        .tab-button:hover::before {
          left: 100%;
        }
        .tab-button:hover {
          border-color: rgba(255,255,255,0.2);
          transform: translateY(-2px);
        }
        .tab-button.active {
          background: linear-gradient(135deg, #3b82f6, #8b5cf6);
          transform: scale(1.05);
          border-color: rgba(255,255,255,0.3);
        }
      `}</style>

      <div className="history-root relative z-10">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <button onClick={onClose} className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition-all duration-200 hover:scale-105">Back</button>
            <h2 className="text-2xl font-bold">Transaction History</h2>
          </div>
          <div className="text-sm text-muted-foreground">
            Total Transactions: {transactions.length}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex gap-2 mb-6 flex-wrap">
          <button
            onClick={() => setActiveTab('buy')}
            className={`tab-button px-6 py-3 rounded-lg font-semibold transition-all duration-200 hover:scale-105 ${
              activeTab === 'buy' 
                ? 'active text-white shadow-lg' 
                : 'bg-blue-600/20 text-blue-300 hover:bg-blue-600/30 hover:shadow-md'
            }`}
          >
            Buy History ({transactions.filter(tx => tx.type === 'buy').length})
          </button>
          <button
            onClick={() => setActiveTab('sell')}
            className={`tab-button px-6 py-3 rounded-lg font-semibold transition-all duration-200 hover:scale-105 ${
              activeTab === 'sell' 
                ? 'active text-white shadow-lg' 
                : 'bg-purple-600/20 text-purple-300 hover:bg-purple-600/30 hover:shadow-md'
            }`}
          >
            Sell History ({transactions.filter(tx => tx.type === 'sell').length})
          </button>
          <button
            onClick={() => setActiveTab('deposit')}
            className={`tab-button px-6 py-3 rounded-lg font-semibold transition-all duration-200 hover:scale-105 ${
              activeTab === 'deposit' 
                ? 'active text-white shadow-lg' 
                : 'bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/30 hover:shadow-md'
            }`}
          >
            Deposit History ({transactions.filter(tx => tx.type === 'deposit').length})
          </button>
          <button
            onClick={() => setActiveTab('withdraw')}
            className={`tab-button px-6 py-3 rounded-lg font-semibold transition-all duration-200 hover:scale-105 ${
              activeTab === 'withdraw' 
                ? 'active text-white shadow-lg' 
                : 'bg-rose-600/20 text-rose-300 hover:bg-rose-600/30 hover:shadow-md'
            }`}
          >
            Withdraw History ({transactions.filter(tx => tx.type === 'withdraw').length})
          </button>
        </div>

        {/* Transactions List */}
        <div className="space-y-4">
          {filteredTransactions.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-4xl mb-4">📊</div>
              <h3 className="text-xl font-semibold mb-2">No {activeTab} transactions yet</h3>
              <p className="text-muted-foreground">
                Your {activeTab} transaction history will appear here once you start trading.
              </p>
            </div>
          ) : (
            filteredTransactions.map((tx) => (
              <div key={tx.id} className="history-card p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h4 className="text-lg font-semibold">{tx.assetTitle}</h4>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(tx.status)}`}>
                        {getStatusIcon(tx.status)} {tx.status}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground">Asset Type:</span>
                        <div className="font-medium">{tx.assetType}</div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Amount:</span>
                        <div className="font-medium">{tx.amount}</div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Price:</span>
                        <div className="font-medium">{tx.priceApt} APT</div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Total:</span>
                        <div className="font-medium">{(tx.amount * tx.priceApt).toFixed(4)} APT</div>
                      </div>
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center justify-between pt-4 border-t border-white/10">
                  <div className="text-xs text-muted-foreground">
                    {new Date(tx.timestamp).toLocaleString()}
                  </div>
                  <div className="text-xs text-muted-foreground font-mono">
                    TX: {tx.txHash.slice(0, 8)}...{tx.txHash.slice(-6)}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

// -------------------- Wallet Connect Button --------------------
const WalletConnectButton: React.FC = () => {
  const { isConnected, account, connect, disconnect, isInstalled, isConnecting, network } = useWallet();
  const [menuOpen, setMenuOpen] = useState(false);
  const [showOptions, setShowOptions] = useState(false);

  // Landing screen when not connected: centered "Connect Wallet" then options
  if (!isConnected) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-900 via-black to-gray-800 relative overflow-hidden">
        <CryptoBackground />
        <CenterGraphBackground />
        <div className="relative z-10 w-full max-w-md mx-auto">
          <div className="bg-popover/90 p-8 rounded-2xl shadow-2xl border flex flex-col items-center text-center gap-4">
            <h2 className="text-2xl font-bold text-primary">Connect Wallet</h2>
            {!showOptions ? (
              <button
                onClick={() => setShowOptions(true)}
                className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl shadow-md"
              >
                <LogIn className="w-5 h-5" />
                Connect Wallet
              </button>
            ) : (
              <div className="w-full flex flex-col gap-3">
                <button
                  onClick={async () => {
                    if (!isInstalled) {
                      window.open("https://petra.app/", "_blank");
                      return;
                    }
                    await connect();
                  }}
                  disabled={isConnecting}
                  className={`w-full flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-white ${isConnecting ? "bg-blue-400" : "bg-blue-600 hover:bg-blue-700"}`}
                >
                  {isConnecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}
                  {isInstalled ? "Continue with Petra Wallet" : "Install Petra Wallet"}
                </button>
                <button
                  onClick={() => alert("Continue with Google coming soon")}
                  className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-white text-black rounded-xl hover:bg-gray-100"
                >
                  {/* No Google icon in lucide-react; keeping text */}
                  Continue with Google
                </button>
                <button
                  onClick={() => alert("Continue with Email coming soon")}
                  className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-secondary text-secondary-foreground rounded-xl hover:bg-secondary/80"
                >
                  <Mail className="w-4 h-4" />
                  Continue with Email
                </button>
                <button
                  onClick={() => setShowOptions(false)}
                  className="w-full px-6 py-2 text-sm text-muted-foreground hover:text-primary"
                >
                  Back
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Connected compact button for header
  if (isConnected && account) {
    return (
      <div className="relative">
        <button
          onClick={() => setMenuOpen(!menuOpen)}
          className="flex items-center gap-2 px-4 py-2 bg-secondary rounded-lg text-primary hover:bg-secondary/80 transition-colors"
        >
          <span>{account.address.slice(0, 6)}...{account.address.slice(-4)}</span>
          {network && (
            <span className="text-xs bg-green-200 px-2 py-1 rounded text-primary">{network.name}</span>
          )}
        </button>
        {menuOpen && (
          <div className="absolute right-0 mt-2 w-64 bg-popover border rounded-lg shadow-lg z-20 overflow-hidden">
            <div className="bg-gradient-to-r from-blue-500/10 to-purple-500/10 p-2 border-b">
              <p className="text-xs text-muted-foreground">Connected to {network?.name}</p>
            </div>
            <button
              onClick={async () => {
                await disconnect();
                setMenuOpen(false);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="w-full px-4 py-2 text-left hover:bg-accent text-destructive flex items-center gap-2"
            >
              <Wallet className="w-4 h-4" />
              Disconnect
            </button>
          </div>
        )}
      </div>
    );
  }

  return null;
};

// -------------------- TxModal (Deposit/Withdraw) --------------------
const TxModal: React.FC<{
  type: "deposit" | "withdraw";
  open: boolean;
  onClose: () => void;
}> = ({ type, open, onClose }) => {
  const { account, signTransaction, addTransaction } = useWallet();
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");

  if (!open) return null;

  const handleSubmit = async () => {
    if (!account) return;
    try {
      const tx = {
        type: "entry_function_payload",
        function: "0x1::coin::transfer",
        arguments: [to, (Number(amount) * 1e8).toString()],
        type_arguments: ["0x1::aptos_coin::AptosCoin"],
      };
      const res = await signTransaction(tx);
      // record deposit/withdraw in history
      addTransaction({
        type: type,
        assetId: `${type}-${Date.now()}`,
        assetTitle: `${type === 'deposit' ? 'Deposit' : 'Withdraw'} APT`,
        assetType: 'APT',
        amount: Number(amount) || 0,
        priceApt: Number(amount) || 0,
        timestamp: Date.now(),
        txHash: res.hash,
        status: 'pending'
      });
      alert(`Transaction submitted: ${res.hash}`);
      onClose();
    } catch (err) {
      alert("Transaction failed");
      console.error(err);
    }
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/40 z-50">
      <div className="bg-popover rounded-2xl shadow-2xl p-6 w-96 transform transition hover:scale-105 border relative overflow-hidden">
        <div className="absolute inset-0 bg-[url('https://assets.codepen.io/13471/sparkles.gif')] bg-cover opacity-5" />
        <h2 className="text-xl font-bold mb-4 capitalize text-primary relative z-10">
          {type} APT
        </h2>
        <div className="space-y-3 relative z-10">
          <input
            type="text"
            placeholder="Wallet Address"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="w-full border rounded-lg px-3 py-2 bg-background text-primary focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <input
            type="number"
            placeholder="Amount (APT)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full border rounded-lg px-3 py-2 bg-background text-primary focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <button
            onClick={handleSubmit}
            className="w-full bg-primary hover:bg-primary/90 text-primary-foreground py-2 rounded-xl shadow-lg hover:shadow-xl transform hover:-translate-y-1 transition flex items-center justify-center gap-2"
          >
            <Coins className="w-4 h-4" />
            Submit Transaction
          </button>
          <button
            onClick={onClose}
            className="w-full bg-secondary hover:bg-secondary/80 text-secondary-foreground py-2 rounded-xl transition"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

// -------------------- App --------------------
const App: React.FC = () => {
  const { isConnected, transactions } = useWallet();
  const [showCreate, setShowCreate] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [showExplore, setShowExplore] = useState(false);
  const [showTrades, setShowTrades] = useState(false);
  const [showTransactionHistory, setShowTransactionHistory] = useState(false);
  const jumpTrade = () => {
    const urls = [
      'https://www.binance.com',
      'https://www.coinbase.com/advanced-trade',
      'https://www.kraken.com/prices',
      'https://www.bybit.com',
      'https://www.okx.com/trade-spot'
    ];
    const target = urls[Math.floor(Math.random() * urls.length)];
    window.open(target, '_blank');
  };

  if (!isConnected) {
    return <WalletConnectButton />;
  }

  if (showExplore) {
    return <ExplorePage onClose={() => setShowExplore(false)} />;
  }

  if (showTrades) {
    return <TradesPage onClose={() => setShowTrades(false)} />;
  }

  if (showTransactionHistory) {
    return <TransactionHistoryPage onClose={() => setShowTransactionHistory(false)} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 relative">
      {/* Header */}
      <header className="bg-background shadow-sm sticky top-0 border-b z-10">
        <div className="max-w-7xl mx-auto px-4 flex justify-between items-center h-16">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setDepositOpen(true)}
              className="px-4 py-2 bg-gradient-to-r from-blue-500 to-indigo-500 text-primary-foreground font-bold rounded-lg shadow-md hover:shadow-lg transition-all hover:scale-105 active:scale-95 group"
            >
              <Coins className="w-4 h-4 inline mr-1 transition-transform group-hover:rotate-12" /> Deposit
            </button>
            <button
              onClick={() => setWithdrawOpen(true)}
              className="px-4 py-2 bg-gradient-to-r from-pink-500 to-red-500 text-primary-foreground font-bold rounded-lg shadow-md hover:shadow-lg transition-all hover:scale-105 active:scale-95 group"
            >
              <ArrowDownToLine className="w-4 h-4 inline mr-1 transition-transform group-hover:rotate-12" /> Withdraw
            </button>
            <button
              onClick={jumpTrade}
              className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-bold rounded-lg shadow-md hover:shadow-lg transition-all hover:scale-105 active:scale-95"
            >
              Jump Trade
            </button>
            <button
              onClick={() => setShowTransactionHistory(true)}
              className="px-4 py-2 bg-gradient-to-r from-green-500 to-emerald-500 text-primary-foreground font-bold rounded-lg shadow-md hover:shadow-lg transition-all hover:scale-105 active:scale-95 relative group"
            >
              <span className="transition-transform group-hover:scale-110">📊</span> Transaction History
              {transactions.length > 0 && (
                <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs rounded-full h-6 w-6 flex items-center justify-center font-bold animate-pulse">
                  {transactions.length}
                </span>
              )}
            </button>
            <ProfileCard />
          </div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
            EscrowMarket
          </h1>
          <WalletConnectButton />
        </div>
      </header>

      {/* Hero */}
      <main className="max-w-7xl mx-auto px-4 py-12 relative">
        <CenterGraphBackground />
        {/* Desert background image for more effective UI */}
        <div className="absolute inset-0 -z-10">
          <img
            src="https://images.unsplash.com/photo-1548013146-72479768bada?q=80&w=1600&auto=format&fit=crop"
            alt="desert"
            className="w-full h-full object-cover opacity-20"
          />
        </div>
        <Hero3D />
        <FallingBubbles />

        {/* Connected State */}
        {isConnected && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-card rounded-xl shadow-lg p-6 text-center border hover:shadow-xl transition-all hover:scale-105 group cursor-pointer">
                <Plus className="w-12 h-12 text-blue-600 mx-auto mb-4 transition-transform group-hover:scale-110 group-hover:rotate-12" />
                <h3 className="text-lg font-semibold text-primary">Create Listing</h3>
                <p className="text-muted-foreground text-sm mb-4">List your NFTs or tokens</p>
                <button
                  onClick={() => setShowCreate(true)}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-primary-foreground py-2 rounded-lg transition-all duration-200 hover:scale-105 hover:shadow-lg active:scale-95"
                >
                  Create Now
                </button>
              </div>
              <div className="bg-card rounded-xl shadow-lg p-6 text-center border hover:shadow-xl transition-all hover:scale-105 group cursor-pointer">
                <Shield className="w-12 h-12 text-green-600 mx-auto mb-4 transition-transform group-hover:scale-110 group-hover:rotate-12" />
                <h3 className="text-lg font-semibold text-primary">Browse Listings</h3>
                <p className="text-muted-foreground text-sm mb-4">Explore NFTs and tokens</p>
                <button onClick={() => setShowExplore(true)} className="w-full bg-green-600 hover:bg-green-700 text-primary-foreground py-2 rounded-lg transition-all duration-200 hover:scale-105 hover:shadow-lg active:scale-95">Explore</button>
              </div>
              <div className="bg-card rounded-xl shadow-lg p-6 text-center border hover:shadow-xl transition-all hover:scale-105 group cursor-pointer">
                <User className="w-12 h-12 text-purple-600 mx-auto mb-4 transition-transform group-hover:scale-110 group-hover:rotate-12" />
                <h3 className="text-lg font-semibold text-primary">My Trades</h3>
                <p className="text-muted-foreground text-sm mb-4">Manage your trades</p>
                <button onClick={() => setShowTrades(true)} className="w-full bg-purple-600 hover:bg-purple-700 text-primary-foreground py-2 rounded-lg transition-all duration-200 hover:scale-105 hover:shadow-lg active:scale-95">View Trades</button>
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="bg-background border-t mt-20 py-6 text-center text-secondary-foreground">
        &copy; 2024 EscrowMarket. Secure P2P Trading on Aptos.
      </footer>

      {/* Modals */}
      <TxModal type="deposit" open={depositOpen} onClose={() => setDepositOpen(false)} />
      <TxModal type="withdraw" open={withdrawOpen} onClose={() => setWithdrawOpen(false)} />

      {/* Create listing modal (re-uses CreateListingModal) */}
      {showCreate && (
        <CreateListingModal
          open={showCreate}
          onClose={() => setShowCreate(false)}
          onSubmit={async (payload) => {
            try {
              if (!window.aptos) {
                alert("Petra not installed.");
                return;
              }
              // Use message signing to avoid generic errors when an entry function does not exist yet
              const acct = await window.aptos.account();
              const message = `Create Listing\nAddress: ${acct.address}\nAsset: ${payload.assetType}\nPrice: ${payload.price} APT\nExpiry: ${payload.expiryTs || 0}`;
              const res = await window.aptos.signMessage({ message, nonce: Date.now().toString() });
              alert(`Listing created. Signature: ${res.signature.slice(0, 16)}...`);
            } catch (err) {
              console.error(err);
              alert("Failed to create listing or signature rejected.");
            } finally {
              setShowCreate(false);
            }
          }}
        />
      )}
    </div>
  );
};

// -------------------- Root with Provider --------------------
const AppWithProviders: React.FC = () => (
  <WalletProvider>
    <App />
  </WalletProvider>
);

export default AppWithProviders;