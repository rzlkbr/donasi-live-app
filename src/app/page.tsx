// File: app/page.tsx
'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { db } from '../lib/firebase';
import { collection, onSnapshot, query, orderBy, limit, Timestamp, doc, getDoc, where } from 'firebase/firestore';
import { Group } from '../types';

interface Donator {
  id: string;
  name: string;
  groupId: string;
  groupName: string;
  totalDonations: number;
  donationCount: number;
}
// ShinyText component removed

// Fungsi helper untuk format mata uang Rupiah
const formatRupiah = (amount: number) => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(amount);
};

// Komponen animasi decode text
const DecodeText = ({ value, duration = 1000 }: { value: number; duration?: number }) => {
  const [displayValue, setDisplayValue] = useState(value);
  const [isAnimating, setIsAnimating] = useState(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const previousValueRef = useRef(value);

  useEffect(() => {
    if (value !== previousValueRef.current && value > previousValueRef.current) {
      setIsAnimating(true);
      const startValue = previousValueRef.current;
      const endValue = value;
      const startTime = Date.now();
      
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      
      intervalRef.current = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        
        if (progress < 1) {
          // Animasi decode dengan karakter random
          const currentValue = startValue + (endValue - startValue) * progress;
          const randomOffset = Math.random() * 1000000;
          setDisplayValue(Math.floor(currentValue + randomOffset));
        } else {
          setDisplayValue(endValue);
          setIsAnimating(false);
          if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
          }
        }
      }, 50);
      
      previousValueRef.current = value;
    } else if (value !== previousValueRef.current) {
      setDisplayValue(value);
      previousValueRef.current = value;
    }
  }, [value, duration]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  return (
    <span className={`transition-all duration-300 ${isAnimating ? 'text-green-400' : 'text-white'}`}>
      {formatRupiah(displayValue)}
    </span>
  );
};

export default function Home() {
  // State untuk menyimpan data groups, donations, donators dan status loading
  const [groups, setGroups] = useState<Group[]>([]);
  const [donators, setDonators] = useState<Donator[]>([]);
  const [donations, setDonations] = useState<{
    id: string;
    donatorName: string;
    groupName: string;
    amount: number;
    notes?: string;
    createdAt: Timestamp;
  }[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [targetAmount, setTargetAmount] = useState(10000000);
  
  // Kategori threshold untuk donasi
  const categories = [
    { threshold: 1000000000, label: '≥ 1 Miliar', icon: '👑' },
    { threshold: 500000000, label: '≥ 500 Juta', icon: '💎' },
    { threshold: 100000000, label: '≥ 100 Juta', icon: '🌟' },
    { threshold: 10000000, label: '≥ 10 Juta', icon: '⭐' },
    { threshold: 1000000, label: '≥ 1 Juta', icon: '✨' },
  ];

  // Fungsi untuk mengambil target dari Firestore
  const fetchTarget = async () => {
    try {
      const configRef = doc(db, 'config', 'settings');
      const configSnap = await getDoc(configRef);
      
      if (configSnap.exists() && configSnap.data().target) {
        setTargetAmount(configSnap.data().target);
      }
    } catch (error) {
      console.error('Error fetching target:', error);
      // Gunakan default target jika gagal
    }
  };

  // --- LOGIKA REAL-TIME FETCHING ---
  useEffect(() => {
    // Ambil target saat pertama kali load
    fetchTarget();
    
    // Query untuk mengambil data dari koleksi 'groups' dan mengurutkannya
    // berdasarkan totalDonasi secara descending (terbesar ke terkecil)
    const groupsQuery = query(collection(db, 'groups'), orderBy('totalDonations', 'desc'));
    
    // Query untuk mengambil donatur berdasarkan total donasi
    const donatorsQuery = query(collection(db, 'donators'), orderBy('totalDonations', 'desc'));
    
    // Query untuk mengambil donasi individual terbaru
    const donationsQuery = query(
      collection(db, 'donations'), 
      orderBy('createdAt', 'desc'), 
      limit(10)
    );

    // onSnapshot adalah listener real-time dari Firestore untuk groups
    const unsubscribeGroups = onSnapshot(groupsQuery, (querySnapshot) => {
      const groupsData: Group[] = [];
      querySnapshot.forEach((doc) => {
        groupsData.push({ id: doc.id, ...doc.data() } as Group);
      });
      console.log('Groups data loaded:', groupsData);
       setGroups(groupsData); // Update state dengan data terbaru
     }, (error) => {
       console.error('Error fetching groups:', error);
     });
    
    // onSnapshot untuk donators
    const unsubscribeDonators = onSnapshot(donatorsQuery, (querySnapshot) => {
      const donatorsData: Donator[] = [];
      querySnapshot.forEach((doc) => {
        donatorsData.push({ id: doc.id, ...doc.data() } as Donator);
      });
      console.log('Donators data loaded:', donatorsData);
      setDonators(donatorsData);
    }, (error) => {
      console.error('Error fetching donators:', error);
    });
    
    // onSnapshot untuk donations
    const unsubscribeDonations = onSnapshot(donationsQuery, (querySnapshot) => {
      const donationsData: {
        id: string;
        donatorName: string;
        groupName: string;
        amount: number;
        notes?: string;
        createdAt: Timestamp;
      }[] = [];
      querySnapshot.forEach((doc) => {
        donationsData.push({ id: doc.id, ...doc.data() } as {
          id: string;
          donatorName: string;
          groupName: string;
          amount: number;
          notes?: string;
          createdAt: Timestamp;
        }); 
      });
      console.log('Donations data loaded:', donationsData);
       setDonations(donationsData);
       setIsLoading(false); // Matikan status loading setelah data dimuat
     }, (error) => {
       console.error('Error fetching donations:', error);
       setIsLoading(false);
     });

    // Cleanup function: Berhenti mendengarkan saat komponen dilepas
    // Ini sangat penting untuk mencegah memory leak
    return () => {
      unsubscribeGroups();
      unsubscribeDonators();
      unsubscribeDonations();
    };
  }, []); // Array kosong berarti efek ini hanya berjalan sekali saat komponen mount

  // --- KALKULASI DATA ---
  const totalDonation = groups.reduce((acc, group) => acc + group.totalDonations, 0);
  const top10Groups = groups.slice(0, 10); // Data sudah terurut dari query

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center text-white">
        <i className="fas fa-spinner fa-spin fa-3x text-yellow-400 mb-4"></i>
        <p className="text-lg">Menghubungkan ke Layanan Donasi...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative">
      {/* Logo di tengah atas - Centered horizontally */}
      <div className="w-full flex justify-center pt-4 pb-2 sm:pt-6 sm:pb-4">
        <img 
          src="/logo-kkq.png" 
          alt="Logo" 
          className="h-16 sm:h-20 md:h-24 w-auto opacity-100 hover:scale-105 transition-all duration-300"
        />
      </div>
      
      <main className="w-full max-w-4xl mx-auto px-4 py-4 sm:py-6">
      {/* Main Display Panel */}
      <div className="panel p-6 md:p-8 my-4 sm:my-6 text-center">
        <h1 className="text-2xl md:text-3xl text-yellow-300 tracking-wider font-bold">
          Total Donasi: <span className="text-4xl md:text-6xl font-extrabold block mt-2"><DecodeText value={totalDonation} duration={1500} /></span>
        </h1>
        {/* Progress Bar Section */}
        <div className="mt-6">
          <div className="flex justify-between items-end mb-1 text-yellow-200 font-semibold">
            <span className="text-lg">{formatRupiah(totalDonation)}</span>
            <span className="text-lg">Target: {formatRupiah(targetAmount)}</span>
          </div>
          <div className="progress-container w-full h-6">
            <div 
              className="progress-bar h-full rounded-full transition-all duration-1000 ease-out" 
              style={{ width: `${Math.min((totalDonation / targetAmount) * 100, 100)}%` }}
            ></div>
          </div>
        </div>
      </div>

      {/* Panel Container untuk Ranking dan Donasi Individual */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top 10 Ranking */}
        <div className="panel p-6">
          <h2 className="text-xl md:text-2xl text-yellow-300 mb-4 text-center tracking-wider font-bold">🏆 Ranking 10 Besar Kelompok</h2>
          <ul className="space-y-3 max-h-80 overflow-y-auto pr-2">
            {groups.length === 0 ? (
              <li className="text-center text-gray-400">Belum ada donasi.</li>
            ) : (
              top10Groups.map((group, index) => (
                <li key={group.id} className="panel bg-opacity-20 p-3 rounded-lg flex justify-between items-center text-lg animate-slide-in" style={{animationDelay: `${index * 0.1}s`}}>
                  <div className="flex items-center gap-3">
                    <span className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                      index === 0 ? 'bg-yellow-500 text-black' :
                      index === 1 ? 'bg-gray-300 text-black' :
                      index === 2 ? 'bg-amber-600 text-white' :
                      'bg-green-600 text-white'
                    }`}>
                      {index + 1}
                    </span>
                    <span className="font-semibold">{group.name}</span>
                  </div>
                  <span className="font-bold text-yellow-300">{formatRupiah(group.totalDonations)}</span>
                </li>
              ))
            )}
          </ul>
        </div>
        
        {/* Panel Donasi Individual */}
        <div className="panel p-6">
          <h2 className="text-xl md:text-2xl text-yellow-300 mb-4 text-center tracking-wider font-bold">💝 Donasi Perorangan Terbaru</h2>
          <ul className="space-y-3 max-h-80 overflow-y-auto pr-2">
            {donations.length === 0 ? (
              <li className="text-center text-gray-400">Belum ada donasi perorangan.</li>
            ) : (
              donations.map((donation, index) => (
                <li key={donation.id} className="panel bg-opacity-20 p-3 rounded-lg flex justify-between items-center text-sm animate-slide-in" style={{animationDelay: `${index * 0.05}s`}}>
                  <div className="flex flex-col">
                    <span className="font-semibold text-white">
                      {donation.donatorName}
                      {donation.groupName && (
                        <span className="text-gray-400"> - {donation.groupName}</span>
                      )}
                      {!donation.groupName && (
                        <span className="text-blue-400 text-xs ml-2">(Individu)</span>
                      )}
                    </span>
                    <span className="text-xs text-gray-300">
                      {donation.createdAt && donation.createdAt.toDate ? 
                        donation.createdAt.toDate().toLocaleDateString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit'
                        }) : 'Waktu tidak tersedia'
                      }
                    </span>
                    {donation.notes && (
                      <span className="text-xs text-yellow-200 italic mt-1">
                        &ldquo;{donation.notes}&rdquo;
                      </span>
                    )}
                  </div>
                  <span className="font-bold text-yellow-300">{formatRupiah(donation.amount)}</span>
                </li>
              ))
            )}
          </ul>
        </div>
      </div>

      {/* Kategori Donasi Panel */}
      <div className="mt-8">
        <h2 className="text-2xl md:text-3xl text-yellow-300 mb-6 text-center tracking-wider font-bold">
          🏆 Kategori Donatur Berdasarkan Nominal
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((category) => {
            const categoryDonators = donators.filter(d => d.totalDonations >= category.threshold);
            return (
              <div key={category.threshold} className="panel p-4">
                <h3 className="text-lg font-bold text-yellow-300 mb-3 flex items-center gap-2">
                  <span className="text-2xl">{category.icon}</span>
                  {category.label}
                  <span className="text-sm text-gray-400">({categoryDonators.length})</span>
                </h3>
                <ul className="space-y-2 max-h-64 overflow-y-auto pr-2">
                  {categoryDonators.length === 0 ? (
                    <li className="text-center text-gray-500 text-sm py-4">Belum ada donatur di kategori ini</li>
                  ) : (
                    categoryDonators.map((donator, index) => (
                      <li key={donator.id} className="panel bg-opacity-10 p-2 rounded-lg text-sm animate-slide-in" style={{animationDelay: `${index * 0.05}s`}}>
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            <div className="font-semibold text-yellow-200">{donator.name}</div>
                            <div className="text-xs text-gray-400">
                              {donator.groupName || <span className="text-blue-400">Donatur Individu</span>}
                            </div>
                          </div>
                          <div className="text-right ml-2">
                            <div className="font-bold text-green-400 text-xs">
                              {formatRupiah(donator.totalDonations)}
                            </div>
                            <div className="text-xs text-gray-500">
                              {donator.donationCount}x donasi
                            </div>
                          </div>
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            );
          })}
        </div>
      </div>

      {/* Admin Controls */}
      <div className="mt-8 text-center">
        <Link href="/admin/login" className="btn-skeuo bg-sky-700 text-green-300 px-6 py-2 text-lg inline-block no-underline font-semibold shadow-lg">
          <i className="fas fa-sign-in-alt mr-2"></i>Admin Login
        </Link>
      </div>

      {/* Footer */}
      <footer className="text-center mt-12 pt-8 text-yellow-400" style={{ borderTop: '2px solid rgba(212, 175, 55, 0.2)' }}>
        <p>© {new Date().getFullYear()} - Aplikasi Donasi Live Balikpapan</p>
        <p className="text-sm opacity-70">Data diperbarui secara real-time</p>
      </footer>
    </main>
    </div>
  );
}