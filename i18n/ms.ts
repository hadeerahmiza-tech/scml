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

  memos: {
    title: 'Nota daripada ibu bapa',
    sub: 'Ibu bapa menghantar nota ini semasa menghantar anak. Mengesahkannya memberitahu ibu bapa bahawa ia telah dibaca.',
    notYetSeen: 'Belum dilihat', acknowledged: 'Telah disahkan', done: 'Selesai',
    replySent: 'Jawapan dihantar:', acknowledge: 'Sahkan', markDone: 'Tanda selesai',
    replyPlaceholder: 'Jawapan kepada ibu bapa (pilihan)', noNotes: 'Tiada nota.',
    from: 'Daripada', collectedBy: 'Dijemput oleh', pickupAt: 'masa jemput',
  },

  activities: {
    title: 'Aktiviti', record: 'Rekod aktiviti',
    whoFor: 'Untuk siapa?',
    wholeClass: 'Satu kelas penuh', wholeClassHint: 'Satu rekod akan muncul pada garis masa setiap kanak-kanak yang menyertainya.',
    oneChild: 'Seorang kanak-kanak', oneChildHint: 'Untuk sesi satu dengan satu atau sesuatu yang hanya dilakukan oleh kanak-kanak itu.',
    from: 'Dari', to: 'Hingga', whatDid: 'Apa yang mereka lakukan?',
    titlePlaceholder: 'cth. Main air dan lukisan span',
    notesForParents: 'Nota untuk ibu bapa',
    notesPlaceholder: 'Apa yang berlaku, apa yang kanak-kanak gemari, apa-apa yang ibu bapa patut tahu.',
    domains: 'Domain pembelajaran (Kurikulum PERMATA Negara)',
    whoTookPart: 'Siapa yang menyertai?',
    participantsHint: 'Semua ditandakan secara lalai. Buang tanda bagi sesiapa yang tidak hadir, dan tambah nota untuk kanak-kanak tertentu jika perlu.',
    childNote: 'Nota khusus untuk kanak-kanak ini (pilihan)',
    saveNotify: 'Simpan dan maklumkan ibu bapa',
    anyChild: 'Mana-mana kanak-kanak', individualNotes: 'Nota individu',
    none: 'Tiada aktiviti direkodkan lagi.', recordFirst: 'Rekod yang pertama',
    addPhotos: 'Tambah gambar', photoLimit: 'gambar ditambah — buang satu untuk menukarnya.',
    photoHint: 'Sehingga {max} gambar bagi setiap aktiviti. Kanak-kanak tanpa kebenaran gambar tidak akan ditandakan. Data lokasi dibuang dan gambar hanya sampai kepada ibu bapa kanak-kanak yang ditandakan.',
    uploading: 'Memuat naik…', upload: 'Muat naik', photosUploaded: 'gambar dimuat naik',
    notTagged: 'Tidak ditandakan (tiada kebenaran gambar)',
    savedCount: 'Disimpan. {n} kanak-kanak direkodkan, {p} ibu bapa dimaklumkan.',
  },

  incidents: {
    title: 'Daftar Insiden', record: 'Rekod insiden', reportTitle: 'Laporan insiden',
    kind: 'Jenis', howSerious: 'Tahap keseriusan', when: 'Bila', where: 'Di mana',
    minor: 'Ringan', moderate: 'Sederhana', serious: 'Serius',
    typeBite: 'Gigitan', typeFall: 'Jatuh', typeScratch: 'Calar', typeBump: 'Terhantuk',
    typeIllness: 'Sakit', typeBehaviour: 'Tingkah laku', typeOther: 'Lain-lain',
    involved: 'Kanak-kanak yang terlibat', addChild: 'Tambah kanak-kanak lain',
    theirPart: 'Peranan mereka', wasHurt: 'Tercedera / terkesan', causedIt: 'Menyebabkannya', witness: 'Saksi',
    injury: 'Kecederaan', revealName: 'Dedahkan nama',
    anonymityNote: 'Setiap keluarga melihat nama anak mereka sendiri. Kanak-kanak yang tidak didedahkan namanya akan dipaparkan kepada keluarga lain sebagai "kanak-kanak yang lain" — jadi jangan tulis nama kanak-kanak itu di dalam keterangan di bawah.',
    whatHappened: 'Apa yang berlaku',
    whatHappenedHint: 'Kedua-dua keluarga akan membaca ini. Tulis "kanak-kanak yang lain" dan bukan nama, melainkan nama itu telah didedahkan.',
    actionTaken: 'Tindakan yang diambil',
    actionPlaceholder: 'Dipujuk, dibersihkan kawasan luka, tuam sejuk…',
    firstAid: 'Bantuan kecemasan diberikan', action: 'Tindakan',
    saveNotify: 'Rekod dan maklumkan keluarga',
    none: 'Tiada insiden direkodkan. Semoga berkekalan.', seen: 'dilihat',
  },

  progress: {
    title: 'Perkembangan kanak-kanak',
    sub: 'Rekodkan tahap kanak-kanak bagi setiap domain PERMATA. Ibu bapa akan melihatnya pada skrin mereka sendiri.',
    chooseChild: 'Pilih kanak-kanak…', addObservation: 'Tambah pemerhatian',
    domain: 'Domain', level: 'Tahap', observedOn: 'Tarikh pemerhatian',
    whatSaw: 'Apa yang anda perhatikan?',
    notePlaceholder: 'cth. Mengira hingga lima tanpa bantuan semasa waktu minum.',
    save: 'Simpan pemerhatian', emerging: 'Baru muncul', developing: 'Sedang berkembang', achieved: 'Telah dicapai',
    none: 'Tiada pemerhatian lagi bagi kanak-kanak ini.',
    saved: 'Disimpan dan ibu bapa telah dimaklumkan.',
  },

  care: {
    sub: 'Makan, tidur, lampin dan minuman. Pilih kanak-kanak, kemudian tekan apa yang berlaku — satu tekanan meliputi seluruh kelas.',
    who: 'Siapa?', selected: 'dipilih', selectEveryone: 'Pilih semua di sini', clear: 'Kosongkan',
    whatHappened: 'Apa yang berlaku?', detailPlaceholder: 'Nota pilihan — untuk semua yang dipilih',
    napStart: 'Mula tidur', nappy: 'Tukar lampin', toilet: 'Tandas', milk: 'Susu', water: 'Air', bath: 'Mandi',
    meal: 'Makan', whichMeal: 'Waktu makan yang mana', howMuch: 'Berapa banyak setiap kanak-kanak makan?',
    allOfIt: 'Semuanya', most: 'Kebanyakannya', some: 'Sebahagian', nothing: 'Langsung tidak',
    saveMeal: 'Simpan rekod makan untuk', todayEntries: 'Rekod hari ini', nothingYet: 'Tiada rekod hari ini lagi.',
    nobodyIn: 'Tiada kanak-kanak yang sudah masuk sekarang.', undo: 'Batalkan', ate: 'makan',
    breakfast: 'Sarapan', morningSnack: 'Minum pagi', lunch: 'Makan tengah hari', afternoonSnack: 'Minum petang',
  },

  children: {
    title: 'Kanak-kanak', addChild: 'Tambah kanak-kanak', importExcel: 'Import dari Excel', allergyWarning: 'Alahan:',
    exportBtn: 'Eksport', exportImportFormat: 'Eksport dalam format import',
    exportFullIds: 'Eksport dengan nombor pengenalan penuh', searchPlaceholder: 'Nama, nama panggilan atau MyKid',
    mykid: 'MyKid', age: 'Umur', program: 'Program', guardian: 'Penjaga', health: 'Kesihatan',
    source: 'Sumber', imported: 'Diimport', manual: 'Manual', byParent: 'Oleh ibu bapa',
    noPhotos: 'Tiada gambar', none: 'Tiada kanak-kanak lagi.',
    unmaskTitle: 'Eksport dengan nombor pengenalan penuh',
    unmaskHint: 'Nombor MyKid ditutup secara lalai. Eksport dengan nombor penuh akan direkodkan dalam log audit atas nama anda.',
    unmaskReason: 'Sebab (wajib)',
  },
  people: {
    title: 'Pengguna', staff: 'Kakitangan', parents: 'Ibu bapa', addPerson: 'Tambah pengguna',
    importStaff: 'Import kakitangan', role: 'Peranan', classrooms: 'Kelas', access: 'Akses',
    invitationPending: 'Jemputan belum disahkan', lastIn: 'Kali terakhir', neverSignedIn: 'Belum pernah log masuk',
    theirLogin: 'E-mel (nama log masuk)', icNumber: 'Nombor kad pengenalan',
    classroomsTaught: 'Kelas yang diajar', linkChildren: 'Pautkan kepada kanak-kanak',
  },
  classes: {
    title: 'Kelas', addClassroom: 'Tambah kelas', enrolled: 'Berdaftar',
    capacity: 'Muatan', teachers: 'Guru', programme: 'Program',
  },
  approvals: {
    title: 'Pendaftaran untuk ditempatkan', waiting: 'menunggu',
    sub: 'Kanak-kanak yang didaftarkan oleh ibu bapa mereka sendiri. Mereka belum berada dalam mana-mana senarai kelas sehingga anda menetapkan kelas.',
    registeredByParent: 'didaftar oleh ibu bapa', submittedBy: 'Dihantar oleh',
    placeInto: 'Tempatkan di', suggested: 'Dicadangkan mengikut umur', full: 'penuh',
    enrol: 'Daftarkan ke kelas ini', decline: 'Tolak',
    declineReason: 'Mengapa kanak-kanak ini tidak boleh didaftarkan?',
    none: 'Tiada pendaftaran menunggu. Ibu bapa boleh mendaftarkan anak melalui aplikasi mereka sendiri.',
    medical: 'Perubatan', diet: 'Pemakanan', bornOn: 'lahir', old: 'umur',
  },
}
