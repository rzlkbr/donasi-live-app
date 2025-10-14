// File: app/admin/dashboard/page.tsx
'use client';

import { useState, useEffect } from 'react';
import { collection, getDocs, addDoc, serverTimestamp, doc, updateDoc, increment, setDoc, writeBatch, getDoc } from 'firebase/firestore';
import { db, auth } from '../../../lib/firebase';
import { useRouter } from 'next/navigation';

// Definisikan tipe data untuk group agar lebih rapi dengan TypeScript
interface Group {
  id: string;
  name: string;
}

// Interface untuk Donator
interface Donator {
  id: string;
  name: string;
  groupId: string | null;
  groupName: string | null;
  totalDonations: number;
  donationCount: number;
}

export default function DashboardPage() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [donators, setDonators] = useState<Donator[]>([]);
  const [selectedGroup, setSelectedGroup] = useState('');
  const [donatorName, setDonatorName] = useState('');
  const [selectedDonatorId, setSelectedDonatorId] = useState('');
  const [showDonatorSuggestions, setShowDonatorSuggestions] = useState(false);
  const [filteredDonators, setFilteredDonators] = useState<Donator[]>([]);
  const [amount, setAmount] = useState('');
  const [displayAmount, setDisplayAmount] = useState('');
  const [amountUnit, setAmountUnit] = useState<'ribu' | 'juta'>('juta');
  const [notes, setNotes] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [showAddGroup, setShowAddGroup] = useState(false);
  const [targetAmount, setTargetAmount] = useState('');
  const [displayTargetAmount, setDisplayTargetAmount] = useState('');
  const [currentTarget, setCurrentTarget] = useState(10000000);
  const [showTargetForm, setShowTargetForm] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showDeleteGroupModal, setShowDeleteGroupModal] = useState(false);
  const [selectedGroupsToDelete, setSelectedGroupsToDelete] = useState<string[]>([]);
  const router = useRouter();

  // Fungsi untuk format angka dengan titik satuan
  const formatNumber = (value: string) => {
    // Hapus semua karakter non-digit
    const numericValue = value.replace(/\D/g, '');
    // Format dengan titik sebagai pemisah ribuan
    return numericValue.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  };

  // Fungsi untuk handle perubahan input amount
  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputValue = e.target.value;
    const numericValue = inputValue.replace(/\D/g, '');
    const formattedValue = formatNumber(inputValue);
    
    setAmount(numericValue); // Simpan nilai numerik untuk database
    setDisplayAmount(formattedValue); // Simpan nilai terformat untuk display
  };

  // Fungsi untuk increment amount (cumulative)
  const incrementAmount = (value: number) => {
    const multiplier = amountUnit === 'juta' ? 1000000 : 1000;
    const incrementValue = value * multiplier;
    const currentAmount = Number(amount) || 0;
    const newAmount = currentAmount + incrementValue;
    setAmount(newAmount.toString());
    setDisplayAmount(formatNumber(newAmount.toString()));
  };

  // Fungsi untuk handle perubahan input target amount
  const handleTargetAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputValue = e.target.value;
    const numericValue = inputValue.replace(/\D/g, '');
    const formattedValue = formatNumber(inputValue);
    
    setTargetAmount(numericValue);
    setDisplayTargetAmount(formattedValue);
  };

  // Fungsi untuk mengambil data semua kelompok dari Firestore
  const fetchGroups = async () => {
    try {
      console.log('Fetching groups from Firestore...');
      const querySnapshot = await getDocs(collection(db, 'groups'));
      console.log('Groups query result:', querySnapshot.size, 'documents');
      
      const groupsData = querySnapshot.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name,
      }));
      console.log('Groups data:', groupsData);
      setGroups(groupsData);
      
      if (groupsData.length === 0) {
         setMessage('Peringatan: Belum ada kelompok yang tersedia. Silakan tambahkan kelompok terlebih dahulu.');
         setShowAddGroup(true);
       }
    } catch (error) {
      console.error('Error fetching groups:', error);
      setMessage('Error: Gagal memuat data kelompok.');
    }
  };

  // Fungsi untuk mengambil data semua donatur dari Firestore
  const fetchDonators = async () => {
    try {
      console.log('Fetching donators from Firestore...');
      const querySnapshot = await getDocs(collection(db, 'donators'));
      console.log('Donators query result:', querySnapshot.size, 'documents');
      
      const donatorsData = querySnapshot.docs.map(doc => ({
        id: doc.id,
        name: doc.data().name,
        groupId: doc.data().groupId,
        groupName: doc.data().groupName,
        totalDonations: doc.data().totalDonations || 0,
        donationCount: doc.data().donationCount || 0,
      }));
      console.log('Donators data:', donatorsData);
      setDonators(donatorsData);
    } catch (error) {
      console.error('Error fetching donators:', error);
    }
  };

  // Fungsi untuk handle perubahan input nama donatur dengan auto-complete
  const handleDonatorNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setDonatorName(value);
    
    // Clear selected donator when user manually types (to avoid stale ID)
    if (selectedDonatorId) {
      setSelectedDonatorId('');
    }
    
    if (value.trim() === '') {
      setFilteredDonators([]);
      setShowDonatorSuggestions(false);
      setSelectedDonatorId('');
      setSelectedGroup('');
      return;
    }
    
    // Filter donators berdasarkan input
    const filtered = donators.filter(donator =>
      donator.name.toLowerCase().includes(value.toLowerCase())
    );
    
    setFilteredDonators(filtered);
    setShowDonatorSuggestions(filtered.length > 0);
  };

  // Fungsi untuk memilih donatur dari suggestions
  const handleSelectDonator = (donator: Donator) => {
    setDonatorName(donator.name);
    setSelectedDonatorId(donator.id);
    setSelectedGroup(donator.groupId || '');
    setShowDonatorSuggestions(false);
    setFilteredDonators([]);
  };

  // Fungsi untuk mengambil target saat ini dari Firestore
  const fetchCurrentTarget = async () => {
    try {
      const configRef = doc(db, 'config', 'settings');
      const configSnap = await getDocs(collection(db, 'config'));
      
      if (!configSnap.empty) {
        const configDoc = configSnap.docs.find(doc => doc.id === 'settings');
        if (configDoc && configDoc.data().target) {
          setCurrentTarget(configDoc.data().target);
        }
      }
    } catch (error) {
      console.error('Error fetching target:', error);
      // Gunakan default target jika gagal
    }
  };

  // 1. Ambil data semua kelompok, donatur, dan target dari Firestore saat halaman dimuat
  useEffect(() => {
    fetchGroups();
    fetchDonators();
    fetchCurrentTarget();
  }, []);

  // 2. Fungsi untuk handle submit form
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    console.log('Form submitted with:', { donatorName, selectedGroup, amount, notes });
    
    if (!donatorName.trim() || !amount) {
      setMessage('Error: Nama Donatur dan Nominal wajib diisi.');
      return;
    }

    if (Number(amount) <= 0) {
      setMessage('Error: Nominal donasi harus lebih dari 0.');
      return;
    }

    // Cari nama kelompok berdasarkan ID yang dipilih (jika ada)
    const selectedGroupData = selectedGroup ? groups.find(group => group.id === selectedGroup) : null;
    const groupName = selectedGroupData ? selectedGroupData.name : null;
    const isIndividualDonor = !selectedGroup;

    setIsLoading(true);
    setMessage('');

    try {
      const user = auth.currentUser;
      console.log('Current user:', user?.email);
      
      if (!user) {
        throw new Error("Admin tidak terautentikasi. Silakan login kembali.");
      }
      
      // Cari atau buat donatur
      let donatorId = selectedDonatorId;
      
      if (!donatorId) {
        // Donatur baru, buat dokumen donatur
        const donatorData = {
          name: donatorName.trim(),
          groupId: selectedGroup || null,
          groupName: groupName || null,
          totalDonations: Number(amount),
          donationCount: 1,
          createdAt: serverTimestamp(),
          lastUpdated: serverTimestamp()
        };
        
        const donatorRef = await addDoc(collection(db, 'donators'), donatorData);
        donatorId = donatorRef.id;
        console.log('New donator created with ID:', donatorId);
      } else {
        // Donatur sudah ada, verifikasi apakah masih ada di database
        const donatorRef = doc(db, 'donators', donatorId);
        const donatorSnap = await getDoc(donatorRef);
        
        if (donatorSnap.exists()) {
          // Donator exists, update it
          await updateDoc(donatorRef, {
            totalDonations: increment(Number(amount)),
            donationCount: increment(1),
            lastUpdated: serverTimestamp(),
            // Update group jika berubah
            groupId: selectedGroup || null,
            groupName: groupName || null
          });
          console.log('Donator updated:', donatorId);
        } else {
          // Donator tidak ada lagi, buat baru
          console.log('Donator not found, creating new one');
          const donatorData = {
            name: donatorName.trim(),
            groupId: selectedGroup || null,
            groupName: groupName || null,
            totalDonations: Number(amount),
            donationCount: 1,
            createdAt: serverTimestamp(),
            lastUpdated: serverTimestamp()
          };
          
          const newDonatorRef = await addDoc(collection(db, 'donators'), donatorData);
          donatorId = newDonatorRef.id;
          console.log('New donator created with ID:', donatorId);
          
          // Clear selected donator ID to avoid future issues
          setSelectedDonatorId('');
        }
      }
      
      const donationData = {
        donatorId: donatorId,
        donatorName: donatorName.trim(),
        groupId: selectedGroup || null,
        groupName: groupName || null,
        amount: Number(amount),
        notes: notes || '',
        createdAt: serverTimestamp(),
        createdBy: user.uid,
        createdByEmail: user.email
      };
      
      console.log('Adding donation:', donationData);
      
      // 3. Tambahkan dokumen baru ke collection 'donations'
      const docRef = await addDoc(collection(db, 'donations'), donationData);
      
      console.log('Donation added with ID:', docRef.id);
      
      // 4. Update totalDonations di dokumen group secara manual (jika ada group)
      if (selectedGroup) {
        const groupRef = doc(db, 'groups', selectedGroup);
        await updateDoc(groupRef, {
          totalDonations: increment(Number(amount)),
          donationCount: increment(1),
          lastUpdated: serverTimestamp()
        });
        console.log('Group totalDonations updated successfully');
      }
      
      const successMessage = isIndividualDonor 
        ? `Sukses! Donasi Rp ${Number(amount).toLocaleString('id-ID')} atas nama "${donatorName}" berhasil ditambahkan sebagai donatur individu.`
        : `Sukses! Donasi Rp ${Number(amount).toLocaleString('id-ID')} atas nama "${donatorName}" berhasil ditambahkan ke ${groupName}.`;
      setMessage(successMessage);
      
      // Refresh donators list
      await fetchDonators();
      
      // Reset form
      setDonatorName('');
      setSelectedDonatorId('');
      setSelectedGroup('');
      setAmount('');
      setDisplayAmount('');
      setNotes('');
    } catch (error) {
      console.error("Error adding donation: ", error);
      setMessage(`Gagal menambahkan donasi: ${error instanceof Error ? error.message : 'Terjadi kesalahan tidak dikenal'}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Fungsi untuk menambah kelompok baru
  const handleAddGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!newGroupName.trim()) {
      setMessage('Error: Nama kelompok tidak boleh kosong.');
      return;
    }

    setIsLoading(true);
    setMessage('');

    try {
      const user = auth.currentUser;
      if (!user) {
        throw new Error("Admin tidak terautentikasi. Silakan login kembali.");
      }
      
      const groupData = {
        name: newGroupName.trim(),
        totalDonations: 0,
        donationCount: 0,
        createdAt: serverTimestamp(),
        createdBy: user.uid,
        createdByEmail: user.email
      };
      
      console.log('Adding group:', groupData);
      
      const docRef = await addDoc(collection(db, 'groups'), groupData);
      
      console.log('Group added with ID:', docRef.id);
      
      // Update local state
      const newGroup = { id: docRef.id, name: newGroupName.trim() };
      setGroups(prev => [...prev, newGroup]);
      
      setMessage(`Sukses! Kelompok "${newGroupName.trim()}" berhasil ditambahkan.`);
      setNewGroupName('');
      setShowAddGroup(false);
      
    } catch (error) {
      console.error("Error adding group: ", error);
      setMessage(`Gagal menambahkan kelompok: ${error instanceof Error ? error.message : 'Terjadi kesalahan tidak dikenal'}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Fungsi untuk mengubah target donasi
  const handleUpdateTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!targetAmount || Number(targetAmount) <= 0) {
      setMessage('Error: Target donasi harus lebih dari 0.');
      return;
    }

    if (!confirm(`Anda yakin ingin mengubah target donasi menjadi Rp ${Number(targetAmount).toLocaleString('id-ID')}?`)) {
      return;
    }

    setIsLoading(true);
    setMessage('');

    try {
      const user = auth.currentUser;
      if (!user) {
        throw new Error("Admin tidak terautentikasi. Silakan login kembali.");
      }

      // Update target di collection config
      const configRef = doc(db, 'config', 'settings');
      await setDoc(configRef, {
        target: Number(targetAmount),
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
        updatedByEmail: user.email
      }, { merge: true });

      setCurrentTarget(Number(targetAmount));
      setMessage(`Sukses! Target donasi berhasil diubah menjadi Rp ${Number(targetAmount).toLocaleString('id-ID')}.`);
      setTargetAmount('');
      setDisplayTargetAmount('');
      setShowTargetForm(false);
    } catch (error) {
      console.error("Error updating target: ", error);
      setMessage(`Gagal mengubah target: ${error instanceof Error ? error.message : 'Terjadi kesalahan tidak dikenal'}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Fungsi untuk mereset semua data (donations, groups, donators)
  const handleResetAllData = async () => {
    setIsLoading(true);
    setMessage('');

    try {
      const user = auth.currentUser;
      if (!user) {
        throw new Error("Admin tidak terautentikasi. Silakan login kembali.");
      }

      // Batch untuk menghapus semua data
      const batch = writeBatch(db);

      // 1. Hapus semua donasi
      const donationsSnapshot = await getDocs(collection(db, 'donations'));
      donationsSnapshot.forEach((donationDoc) => {
        batch.delete(donationDoc.ref);
      });

      // 2. Hapus semua groups
      const groupsSnapshot = await getDocs(collection(db, 'groups'));
      groupsSnapshot.forEach((groupDoc) => {
        batch.delete(groupDoc.ref);
      });

      // 3. Hapus semua donators
      const donatorsSnapshot = await getDocs(collection(db, 'donators'));
      donatorsSnapshot.forEach((donatorDoc) => {
        batch.delete(donatorDoc.ref);
      });

      // Commit batch
      await batch.commit();

      setMessage('Sukses! Semua data (donasi, kelompok, dan donatur) telah dihapus.');
      setShowResetConfirm(false);
      
      // Refresh data
      await fetchGroups();
      await fetchDonators();
    } catch (error) {
      console.error("Error resetting data: ", error);
      setMessage(`Gagal mereset data: ${error instanceof Error ? error.message : 'Terjadi kesalahan tidak dikenal'}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Fungsi untuk toggle select all groups
  const handleToggleSelectAll = () => {
    if (selectedGroupsToDelete.length === groups.length) {
      setSelectedGroupsToDelete([]);
    } else {
      setSelectedGroupsToDelete(groups.map(g => g.id));
    }
  };

  // Fungsi untuk toggle individual group selection
  const handleToggleGroupSelection = (groupId: string) => {
    if (selectedGroupsToDelete.includes(groupId)) {
      setSelectedGroupsToDelete(selectedGroupsToDelete.filter(id => id !== groupId));
    } else {
      setSelectedGroupsToDelete([...selectedGroupsToDelete, groupId]);
    }
  };

  // Fungsi untuk menghapus kelompok yang dipilih
  const handleDeleteSelectedGroups = async () => {
    if (selectedGroupsToDelete.length === 0) {
      setMessage('Error: Pilih minimal satu kelompok untuk dihapus.');
      return;
    }

    if (!confirm(`Anda yakin ingin menghapus ${selectedGroupsToDelete.length} kelompok? Semua data donasi terkait kelompok ini juga akan dihapus.`)) {
      return;
    }

    setIsLoading(true);
    setMessage('');

    try {
      const user = auth.currentUser;
      if (!user) {
        throw new Error("Admin tidak terautentikasi. Silakan login kembali.");
      }

      const batch = writeBatch(db);

      // Hapus semua donations terkait kelompok yang dipilih
      const donationsSnapshot = await getDocs(collection(db, 'donations'));
      donationsSnapshot.forEach((donationDoc) => {
        const donationData = donationDoc.data();
        if (selectedGroupsToDelete.includes(donationData.groupId)) {
          batch.delete(donationDoc.ref);
        }
      });

      // Hapus semua donators terkait kelompok yang dipilih
      const donatorsSnapshot = await getDocs(collection(db, 'donators'));
      donatorsSnapshot.forEach((donatorDoc) => {
        const donatorData = donatorDoc.data();
        if (selectedGroupsToDelete.includes(donatorData.groupId)) {
          batch.delete(donatorDoc.ref);
        }
      });

      // Hapus groups yang dipilih
      selectedGroupsToDelete.forEach((groupId) => {
        const groupRef = doc(db, 'groups', groupId);
        batch.delete(groupRef);
      });

      await batch.commit();

      setMessage(`Sukses! ${selectedGroupsToDelete.length} kelompok dan data terkait berhasil dihapus.`);
      setShowDeleteGroupModal(false);
      setSelectedGroupsToDelete([]);
      
      // Refresh data
      await fetchGroups();
      await fetchDonators();
    } catch (error) {
      console.error("Error deleting groups: ", error);
      setMessage(`Gagal menghapus kelompok: ${error instanceof Error ? error.message : 'Terjadi kesalahan tidak dikenal'}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    await auth.signOut();
    router.push('/admin/login');
  }

  return (
    <div className="min-h-screen p-4 sm:p-8">
      {/* Logo di tengah atas */}
      <div className="w-full flex justify-center mb-4 sm:mb-6">
        <img 
          src="/logo-kkq.png" 
          alt="Logo" 
          className="h-12 sm:h-16 md:h-20 w-auto opacity-100 hover:scale-105 transition-all duration-300"
        />
      </div>
      
      <div className="max-w-4xl mx-auto">
        <div className="panel p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-6">
            <h1 className="text-2xl sm:text-3xl font-bold text-yellow-300">Dashboard Admin</h1>
            <button
              onClick={handleLogout}
              className="btn-skeuo btn-clear text-sm py-2 px-4 w-full sm:w-auto"
            >
              <i className="fas fa-sign-out-alt mr-2"></i>Logout
            </button>
          </div>
        <div className="p-6 sm:p-8">
          {/* Target Management Section */}
          <div className="mb-6 panel p-4">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h2 className="text-xl font-semibold text-yellow-300">Manajemen Target</h2>
                <p className="text-yellow-200">Target saat ini: Rp {currentTarget.toLocaleString('id-ID')}</p>
              </div>
              <button
                onClick={() => setShowTargetForm(!showTargetForm)}
                className="btn-skeuo bg-green-700 hover:bg-green-800 text-white px-4 py-2 shadow-lg"
              >
                {showTargetForm ? 'Tutup' : 'Ubah Target'}
              </button>
            </div>

            {showTargetForm && (
              <form onSubmit={handleUpdateTarget} className="space-y-4">
                <div>
                  <label htmlFor="targetAmount" className="block text-sm font-medium text-yellow-200 mb-2">
                    Target Donasi Baru
                  </label>
                  <input
                    type="text"
                    id="targetAmount"
                    value={displayTargetAmount}
                    onChange={handleTargetAmountChange}
                    placeholder="Masukkan target donasi baru"
                    className="w-full input-inset px-3 py-2"
                    required
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="btn-skeuo bg-green-700 hover:bg-green-800 text-white px-4 py-2 disabled:opacity-50 shadow-lg"
                  >
                    {isLoading ? 'Mengubah...' : 'Ubah Target'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowTargetForm(false);
                      setTargetAmount('');
                      setDisplayTargetAmount('');
                    }}
                    className="btn-skeuo btn-clear px-4 py-2"
                  >
                    Batal
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Data Management Section */}
          <div className="mb-6 panel p-4">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h2 className="text-xl font-semibold text-yellow-300">Manajemen Data</h2>
                <p className="text-yellow-200 text-sm">Kelola data donasi dan kelompok</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowDeleteGroupModal(true)}
                  className="btn-skeuo bg-orange-700 hover:bg-orange-800 text-white px-4 py-2 shadow-lg"
                  disabled={groups.length === 0}
                >
                  <i className="fas fa-trash mr-2"></i>Hapus Kelompok
                </button>
                <button
                  onClick={() => setShowResetConfirm(true)}
                  className="btn-skeuo bg-red-700 hover:bg-red-800 text-white px-4 py-2 shadow-lg"
                >
                  <i className="fas fa-exclamation-triangle mr-2"></i>Reset Semua Data
                </button>
              </div>
            </div>

            {showResetConfirm && (
              <div className="bg-red-900 bg-opacity-20 border border-red-500 rounded-lg p-4">
                <h3 className="text-lg font-semibold text-red-300 mb-2">Konfirmasi Reset Semua Data</h3>
                <p className="text-red-200 mb-4">
                  Tindakan ini akan menghapus SEMUA data termasuk:
                </p>
                <ul className="list-disc list-inside text-red-200 mb-4 space-y-1">
                  <li>Semua donasi</li>
                  <li>Semua kelompok</li>
                  <li>Semua data donatur</li>
                </ul>
                <p className="text-red-300 font-semibold mb-4">Tindakan ini TIDAK DAPAT DIBATALKAN!</p>
                <div className="flex gap-2">
                  <button
                    onClick={handleResetAllData}
                    disabled={isLoading}
                    className="btn-skeuo bg-red-700 hover:bg-red-800 text-white px-4 py-2 disabled:opacity-50 shadow-lg"
                  >
                    {isLoading ? 'Mereset...' : 'Ya, Reset Semua Data'}
                  </button>
                  <button
                    onClick={() => setShowResetConfirm(false)}
                    className="btn-skeuo btn-clear px-4 py-2"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Delete Group Modal */}
          {showDeleteGroupModal && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
              <div className="panel p-6 max-w-2xl w-full max-h-[80vh] overflow-y-auto">
                <h3 className="text-2xl font-semibold text-yellow-300 mb-4">
                  <i className="fas fa-trash mr-2"></i>Hapus Kelompok
                </h3>
                <p className="text-yellow-200 mb-4">
                  Pilih kelompok yang ingin dihapus. Semua data donasi terkait kelompok yang dipilih juga akan dihapus.
                </p>
                
                {groups.length > 0 ? (
                  <>
                    <div className="mb-4">
                      <label className="flex items-center space-x-2 cursor-pointer hover:bg-yellow-600 hover:bg-opacity-10 p-2 rounded">
                        <input
                          type="checkbox"
                          checked={selectedGroupsToDelete.length === groups.length}
                          onChange={handleToggleSelectAll}
                          className="w-5 h-5"
                        />
                        <span className="text-yellow-300 font-semibold">Pilih Semua</span>
                      </label>
                    </div>
                    
                    <div className="space-y-2 mb-6 max-h-60 overflow-y-auto border border-gray-700 rounded-lg p-2">
                      {groups.map((group) => (
                        <label
                          key={group.id}
                          className="flex items-center space-x-2 cursor-pointer hover:bg-yellow-600 hover:bg-opacity-10 p-2 rounded transition-colors"
                        >
                          <input
                            type="checkbox"
                            checked={selectedGroupsToDelete.includes(group.id)}
                            onChange={() => handleToggleGroupSelection(group.id)}
                            className="w-5 h-5"
                          />
                          <span className="text-yellow-200">{group.name}</span>
                        </label>
                      ))}
                    </div>
                    
                    {selectedGroupsToDelete.length > 0 && (
                      <p className="text-orange-400 mb-4">
                        <i className="fas fa-exclamation-triangle mr-2"></i>
                        {selectedGroupsToDelete.length} kelompok dipilih untuk dihapus
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-gray-400 mb-4">Tidak ada kelompok tersedia.</p>
                )}
                
                <div className="flex gap-2">
                  <button
                    onClick={handleDeleteSelectedGroups}
                    disabled={isLoading || selectedGroupsToDelete.length === 0}
                    className="btn-skeuo bg-red-700 hover:bg-red-800 text-white px-4 py-2 disabled:opacity-50 shadow-lg"
                  >
                    {isLoading ? 'Menghapus...' : 'Hapus Kelompok Terpilih'}
                  </button>
                  <button
                    onClick={() => {
                      setShowDeleteGroupModal(false);
                      setSelectedGroupsToDelete([]);
                    }}
                    className="btn-skeuo btn-clear px-4 py-2"
                    disabled={isLoading}
                  >
                    Batal
                  </button>
                </div>
              </div>
            </div>
          )}

          
          <h2 className="text-xl font-semibold text-yellow-300 mb-4">Input Donasi Baru</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Input Nama Donatur dengan Auto-complete */}
            <div className="relative">
              <label htmlFor="donatorName" className="block text-sm font-medium text-yellow-200 mb-2">
                Nama Donatur <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                id="donatorName"
                value={donatorName}
                onChange={handleDonatorNameChange}
                onFocus={() => donatorName && filteredDonators.length > 0 && setShowDonatorSuggestions(true)}
                onBlur={() => setTimeout(() => setShowDonatorSuggestions(false), 200)}
                required
                className={`w-full input-inset px-3 py-2 ${
                  selectedDonatorId ? 'border-2 border-green-500' : ''
                }`}
                placeholder="Ketik nama donatur..."
                autoComplete="off"
              />
              {showDonatorSuggestions && filteredDonators.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-gray-800 border border-yellow-400 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                  {filteredDonators.map((donator) => (
                    <button
                      key={donator.id}
                      type="button"
                      onClick={() => handleSelectDonator(donator)}
                      className="w-full text-left px-4 py-2 hover:bg-yellow-600 hover:bg-opacity-20 transition-colors border-b border-gray-700 last:border-b-0"
                    >
                      <div className="flex justify-between items-center">
                        <div>
                          <div className="text-yellow-200 font-semibold">{donator.name}</div>
                          <div className="text-xs text-gray-400">
                            {donator.groupName || <span className="text-blue-400">Donatur Individu</span>}
                          </div>
                        </div>
                        <div className="text-xs text-green-400">
                          Total: Rp {donator.totalDonations.toLocaleString('id-ID')}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
              {selectedDonatorId ? (
                <p className="text-xs text-green-400 mt-1">
                  <i className="fas fa-check-circle mr-1"></i>
                  Donatur yang sudah ada dipilih - donasi akan ditambahkan ke riwayat mereka
                </p>
              ) : (
                <p className="text-xs text-gray-400 mt-1">Ketik untuk mencari donatur yang sudah ada atau masukkan nama baru</p>
              )}
            </div>

            {/* Pilih Kelompok dengan tombol Add Group */}
            <div>
              <label htmlFor="group" className="block text-sm font-medium text-yellow-200 mb-2">
                Kelompok <span className="text-gray-400 text-xs">(Opsional - Kosongkan untuk donatur individu)</span>
              </label>
              <div className="flex gap-2">
                {!showAddGroup ? (
                  <>
                    <select
                      id="group"
                      value={selectedGroup}
                      onChange={(e) => setSelectedGroup(e.target.value)}
                      className="flex-1 input-inset px-3 py-2"
                    >
                      <option value="">-- Donatur Individu (Tanpa Kelompok) --</option>
                      {groups.map((group) => (
                        <option key={group.id} value={group.id}>
                          {group.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setShowAddGroup(true)}
                      className="btn-skeuo bg-green-700 hover:bg-green-800 text-white px-4 py-2 shadow-lg whitespace-nowrap"
                    >
                      <i className="fas fa-plus mr-2"></i>Tambah
                    </button>
                  </>
                ) : (
                  <>
                    <input
                      type="text"
                      value={newGroupName}
                      onChange={(e) => setNewGroupName(e.target.value)}
                      placeholder="Nama kelompok baru"
                      className="flex-1 input-inset px-3 py-2"
                      disabled={isLoading}
                    />
                    <button
                      type="button"
                      onClick={handleAddGroup}
                      disabled={isLoading || !newGroupName.trim()}
                      className="btn-skeuo bg-blue-700 hover:bg-blue-800 text-white px-4 py-2 disabled:opacity-50 shadow-lg whitespace-nowrap"
                    >
                      <i className="fas fa-check mr-2"></i>Simpan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddGroup(false);
                        setNewGroupName('');
                      }}
                      className="btn-skeuo btn-clear px-4 py-2"
                      disabled={isLoading}
                    >
                      <i className="fas fa-times"></i>
                    </button>
                  </>
                )}
              </div>
              {selectedDonatorId && !showAddGroup && (
                <p className="text-xs text-green-400 mt-1">
                  <i className="fas fa-info-circle mr-1"></i>
                  Kelompok terisi otomatis dari data donatur
                </p>
              )}
              {!selectedGroup && !showAddGroup && (
                <p className="text-xs text-blue-400 mt-1">
                  <i className="fas fa-user mr-1"></i>
                  Donasi akan dicatat sebagai donatur individu
                </p>
              )}
            </div>

            {/* Input Nominal dengan Tombol Increment */}
            <div>
              <label htmlFor="amount" className="block text-sm font-medium text-yellow-200 mb-2">
                Jumlah Donasi <span className="text-red-400">*</span>
              </label>
              
              <input
                type="text"
                id="amount"
                value={displayAmount}
                onChange={handleAmountChange}
                required
                className="w-full input-inset px-3 py-2 mb-2"
                placeholder="Masukkan nominal (contoh: 100.000)"
              />
              
              {displayAmount && (
                <p className="text-xs text-yellow-400 mb-2">
                  Nominal saat ini: Rp {Number(amount).toLocaleString('id-ID')}
                </p>
              )}

              {/* Pilihan Satuan */}
              <div className="flex gap-2 mb-2">
                <button
                  type="button"
                  onClick={() => setAmountUnit('ribu')}
                  className={`btn-skeuo px-4 py-2 text-sm transition-colors ${
                    amountUnit === 'ribu' 
                      ? 'bg-yellow-600 text-white' 
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                >
                  Ribu (K)
                </button>
                <button
                  type="button"
                  onClick={() => setAmountUnit('juta')}
                  className={`btn-skeuo px-4 py-2 text-sm transition-colors ${
                    amountUnit === 'juta' 
                      ? 'bg-yellow-600 text-white' 
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                >
                  Juta (M)
                </button>
              </div>

              {/* Tombol Increment Nominal */}
              <div className="mb-2">
                <p className="text-xs text-gray-400 mb-2">
                  <i className="fas fa-info-circle mr-1"></i>
                  Klik tombol untuk menambahkan nilai (kumulatif)
                </p>
                <div className="grid grid-cols-5 gap-2">
                  <button
                    type="button"
                    onClick={() => incrementAmount(1)}
                    className="btn-skeuo bg-green-700 hover:bg-green-800 text-white px-2 py-2 text-sm shadow-lg"
                  >
                    +1 {amountUnit === 'juta' ? 'Jt' : 'Rb'}
                  </button>
                  <button
                    type="button"
                    onClick={() => incrementAmount(10)}
                    className="btn-skeuo bg-green-700 hover:bg-green-800 text-white px-2 py-2 text-sm shadow-lg"
                  >
                    +10 {amountUnit === 'juta' ? 'Jt' : 'Rb'}
                  </button>
                  <button
                    type="button"
                    onClick={() => incrementAmount(50)}
                    className="btn-skeuo bg-green-700 hover:bg-green-800 text-white px-2 py-2 text-sm shadow-lg"
                  >
                    +50 {amountUnit === 'juta' ? 'Jt' : 'Rb'}
                  </button>
                  <button
                    type="button"
                    onClick={() => incrementAmount(100)}
                    className="btn-skeuo bg-green-700 hover:bg-green-800 text-white px-2 py-2 text-sm shadow-lg"
                  >
                    +100 {amountUnit === 'juta' ? 'Jt' : 'Rb'}
                  </button>
                  <button
                    type="button"
                    onClick={() => incrementAmount(500)}
                    className="btn-skeuo bg-green-700 hover:bg-green-800 text-white px-2 py-2 text-sm shadow-lg"
                  >
                    +500 {amountUnit === 'juta' ? 'Jt' : 'Rb'}
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="notes" className="block text-sm font-medium text-yellow-200 mb-2">
                Catatan (Opsional)
              </label>
              <textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                className="w-full input-inset px-3 py-2 resize-none"
                placeholder="Tambahkan catatan jika diperlukan"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full btn-skeuo bg-blue-700 hover:bg-blue-800 text-white font-bold py-3 px-4 disabled:opacity-50 shadow-lg transition-colors"
            >
              <i className="fas fa-plus-circle mr-2"></i>
              {isLoading ? 'Memproses...' : 'Tambah Donasi'}
            </button>
          </form>
          {message && <p className="mt-4 text-center text-sm">{message}</p>}
        </div>
        </div>
      </div>
    </div>
  );
}