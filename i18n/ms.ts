/**
 * Bahasa Malaysia (ms-MY) — not Indonesian.
 * Malaysian forms used deliberately throughout:
 *   kesihatan (not kesehatan) · aktiviti (not aktivitas) · alahan (not alergi)
 *   ubat (not obat) · kata laluan (not kata sandi) · tetapan (not pengaturan)
 *   yuran (not iuran/biaya) · invois (not faktur) · resit (not kwitansi)
 *   eksport (not ekspor) · maklumat (not informasi) · senarai (not daftar)
 *   hantar (not kirim) · padam (not hapus) · pejabat (not kantor)
 *   akaun (not rekening) · kecemasan (not darurat) · sila (not silakan)
 */
export default {
  lang: { name: 'Bahasa Melayu', pick: 'Pilih bahasa anda', sub: 'Anda boleh menukarnya bila-bila masa di bar atas.', continue: 'Teruskan' },

  nav: {
    daily: 'Harian', learning: 'Pembelajaran', children: 'Kanak-kanak', finance: 'Kewangan', system: 'Sistem',
    dashboard: 'Papan Pemuka', kiosk: 'Kiosk', attendance: 'Kehadiran', careLog: 'Log Penjagaan',
    parentNotes: 'Nota Ibu Bapa', incidents: 'Insiden', activities: 'Aktiviti', progress: 'Perkembangan',
    newsletter: 'Surat Berita', childrenList: 'Kanak-kanak', classrooms: 'Kelas', people: 'Pengguna',
    registrations: 'Pendaftaran', invoices: 'Invois', payments: 'Pembayaran', feePlans: 'Pelan Yuran',
    import: 'Import', export: 'Eksport', auditLog: 'Log Audit',
    today: 'Hari Ini', photos: 'Gambar', notes: 'Nota', reports: 'Laporan', news: 'Berita', fees: 'Yuran',
  },

  account: {
    myProfile: 'Profil Saya', changePassword: 'Tukar Kata Laluan', signOut: 'Log Keluar',
    openKiosk: 'Buka Kiosk', notifications: 'Pemberitahuan', markAllRead: 'Tandakan semua dibaca',
    nothingYet: 'Tiada apa-apa lagi.',
    admin: 'Pentadbir', teacher: 'Guru', parent: 'Ibu Bapa',
  },

  common: {
    save: 'Simpan', cancel: 'Batal', close: 'Tutup', search: 'Cari', add: 'Tambah', remove: 'Buang',
    edit: 'Ubah', view: 'Lihat', back: 'Kembali', send: 'Hantar', submit: 'Hantar', approve: 'Luluskan',
    reject: 'Tolak', all: 'Semua', none: 'Tiada', yes: 'Ya', no: 'Tidak', reason: 'Sebab', date: 'Tarikh',
    time: 'Masa', name: 'Nama', phone: 'Telefon', email: 'E-mel', status: 'Status', notes: 'Nota',
    loading: 'Memuatkan…', saving: 'Menyimpan…', sending: 'Menghantar…', required: 'wajib',
    classroom: 'Kelas', child: 'Kanak-kanak', children: 'kanak-kanak', allClassrooms: 'Semua kelas',
    chooseOne: 'Pilih…', today: 'Hari ini', signedInAs: 'Log masuk sebagai',
  },

  login: {
    title: 'Log masuk ke Taska Si Comel', email: 'E-mel', password: 'Kata Laluan',
    signIn: 'Log Masuk', signingIn: 'Sedang log masuk…', demoAccounts: 'Akaun demo',
    tapToFill: 'Tekan untuk isi', tapHint: 'Tekan untuk isi · tekan dua kali untuk isi dan log masuk',
    failed: 'Tidak dapat log masuk.',
  },

  attendance: {
    notIn: 'Belum masuk', needTemp: 'Perlu suhu', in: 'Sudah masuk', out: 'Sudah keluar', absent: 'Tidak hadir',
    checkIn: 'Daftar Masuk', checkOut: 'Daftar Keluar', temperature: 'Suhu', markAbsent: 'Tanda tidak hadir',
    collectedBy: 'Dijemput oleh', arrived: 'Tiba', home: 'Balik', method: 'Kaedah',
    correctTime: 'Betulkan masa', register: 'Daftar Kehadiran', fever: 'Demam',
    readerOnline: 'Pembaca kad dalam talian', readerOffline: 'Pembaca kad luar talian — daftar masuk secara manual',
    present: 'sudah masuk', notArrived: 'belum tiba', goneHome: 'sudah balik',
  },

  dashboard: {
    centreOverview: 'Gambaran Keseluruhan Pusat', goodDay: 'Selamat sejahtera', hello: 'Salam',
    childrenEnrolled: 'Kanak-kanak berdaftar', inToday: 'Hadir hari ini', people: 'Pengguna',
    outstandingFees: 'Yuran tertunggak', myChildren: 'Kanak-kanak saya', myClasses: 'Kelas saya',
    attendance14: 'Kehadiran, 14 hari lepas', ageSpread: 'Taburan umur',
    classroomOccupancy: 'Penghunian kelas', recentActivity: 'Aktiviti sistem terkini',
    notesNeedingAttention: 'Nota ibu bapa yang perlu perhatian', todayActivities: 'Aktiviti hari ini',
    recordActivity: 'Rekod aktiviti', nothingOutstanding: 'Tiada yang tertunggak.',
  },

  parent: {
    atCentre: 'Di pusat asuhan', notArrivedYet: 'Belum tiba', goneHome: 'Sudah balik',
    sendNote: 'Hantar nota tentang', childProgress: 'Perkembangan {name}', childDay: 'Hari {name}',
    whatDoing: 'Apa yang {name} lakukan', feesDue: 'Yuran perlu dibayar',
    registerAnother: 'Daftar anak yang lain',
    registerSub: 'Isikan maklumat mereka; pihak pusat akan menempatkan mereka di dalam kelas.',
    noChildren: 'Tiada kanak-kanak dipautkan kepada akaun anda lagi.',
    allergyOnFile: 'Alahan direkodkan', payInform: 'Bayar / maklum pembayaran',
  },

  notes: {
    title: 'Nota kepada pusat asuhan',
    sub: 'Guru kelas anak anda dan pejabat akan dimaklumkan sebaik sahaja anda menghantarnya.',
    earlyPickup: 'Jemput awal', clothing: 'Pakaian', lateDropoff: 'Hantar lewat',
    medication: 'Ubat', diet: 'Makanan', absence: 'Tidak hadir hari ini', general: 'Perkara lain',
    whichChild: 'Anak yang mana?', whatAbout: 'Mengenai apa?', forDay: 'Untuk hari yang mana',
    pickupTime: 'Masa jemput', whoCollecting: 'Siapa yang menjemput?', yourNote: 'Nota anda',
    sendToTeacher: 'Hantar kepada guru kelas', sent: 'dihantar', seenByStaff: 'dilihat oleh kakitangan',
    done: 'selesai', notesSent: 'Nota yang anda hantar', noneSent: 'Anda belum menghantar sebarang nota.',
  },

  fees: {
    howToPay: 'Cara membuat pembayaran', bank: 'Bank', accountName: 'Nama akaun',
    accountNumber: 'Nombor akaun', duitnow: 'DuitNow', iHavePaid: 'Saya telah membayar',
    tellUs: 'Maklumkan pembayaran anda', amountPaid: 'Jumlah dibayar', howPaid: 'Cara pembayaran',
    reference: 'Rujukan transaksi', datePaid: 'Tarikh bayar', waitingOffice: 'menunggu pengesahan pejabat',
    receipt: 'Resit',
    payHint: 'Pembayaran dibuat melalui aplikasi perbankan anda sendiri. Halaman ini hanya merekodkan bayaran anda supaya pejabat boleh mengesahkannya.',
    noInvoices: 'Tiada invois lagi.', due: 'tarikh akhir',
  },
}
