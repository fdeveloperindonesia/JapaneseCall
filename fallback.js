// Materi cadangan: dipakai kalau AI (Groq) sedang tidak bisa dihubungi
const Q = (q, options, answer, explain) => ({ q, options, answer, explain });

export const FALLBACK = {
  pemula: {
    slides: [
      { title: 'Salam sehari-hari', narasi: 'Pertama kita belajar salam. Klik kartu untuk mendengar pelafalannya.', items: [
        { jp: 'おはよう', read: 'ohayou', id: 'Selamat pagi' }, { jp: 'こんにちは', read: 'konnichiwa', id: 'Halo / selamat siang' },
        { jp: 'こんばんは', read: 'konbanwa', id: 'Selamat malam' }, { jp: 'ありがとう', read: 'arigatou', id: 'Terima kasih' },
        { jp: 'さようなら', read: 'sayounara', id: 'Selamat tinggal' }] },
      { title: 'Hiragana dasar あ-お', narasi: 'Sekarang lima huruf hiragana pertama: a, i, u, e, o.', items: [
        { jp: 'あ', read: 'a', id: 'bunyi "a"' }, { jp: 'い', read: 'i', id: 'bunyi "i"' }, { jp: 'う', read: 'u', id: 'bunyi "u"' },
        { jp: 'え', read: 'e', id: 'bunyi "e"' }, { jp: 'お', read: 'o', id: 'bunyi "o"' }] },
      { title: 'Angka 1 sampai 5', narasi: 'Terakhir, angka satu sampai lima.', items: [
        { jp: 'いち', read: 'ichi', id: '1' }, { jp: 'に', read: 'ni', id: '2' }, { jp: 'さん', read: 'san', id: '3' },
        { jp: 'よん', read: 'yon', id: '4' }, { jp: 'ご', read: 'go', id: '5' }] }
    ],
    questions: [
      Q('こんにちは artinya?', ['Halo / selamat siang', 'Selamat malam', 'Terima kasih', 'Selamat tinggal'], 0, 'こんにちは dipakai siang hari sebagai sapaan.'),
      Q('"Terima kasih" dalam bahasa Jepang?', ['ありがとう', 'おはよう', 'さようなら', 'こんばんは'], 0, 'ありがとう = arigatou.'),
      Q('Cara baca あ?', ['a', 'i', 'u', 'e'], 0, 'あ dibaca "a".'),
      Q('Cara baca う?', ['u', 'e', 'o', 'i'], 0, 'う dibaca "u".'),
      Q('おはよう dipakai saat?', ['Pagi hari', 'Malam hari', 'Mau tidur', 'Berpisah'], 0, 'おはよう = selamat pagi.'),
      Q('ご artinya angka?', ['5', '3', '1', '2'], 0, 'ご (go) = 5.'),
      Q('さようなら artinya?', ['Selamat tinggal', 'Selamat pagi', 'Maaf', 'Halo'], 0, 'さようなら = sampai jumpa / selamat tinggal.'),
      Q('"Selamat malam" dalam bahasa Jepang?', ['こんばんは', 'おはよう', 'こんにちは', 'ありがとう'], 0, 'こんばんは = konbanwa.'),
      Q('Cara baca え?', ['e', 'o', 'a', 'i'], 0, 'え dibaca "e".'),
      Q('いち artinya angka?', ['1', '2', '3', '4'], 0, 'いち (ichi) = 1.')
    ]
  },
  standar: {
    slides: [
      { title: 'Kosakata makanan & minuman', narasi: 'Kita mulai dari kosakata makanan dan minuman sehari-hari.', items: [
        { jp: 'みず', read: 'mizu', id: 'Air' }, { jp: 'おちゃ', read: 'ocha', id: 'Teh' }, { jp: 'ごはん', read: 'gohan', id: 'Nasi' },
        { jp: 'パン', read: 'pan', id: 'Roti' }, { jp: 'さかな', read: 'sakana', id: 'Ikan' }] },
      { title: 'Kaiwa: berkenalan', narasi: 'Sekarang kalimat percakapan untuk berkenalan dan berbelanja.', items: [
        { jp: 'はじめまして', read: 'hajimemashite', id: 'Salam kenal' }, { jp: 'わたしは〜です', read: 'watashi wa ~ desu', id: 'Saya adalah ~' },
        { jp: 'おなまえは？', read: 'onamae wa?', id: 'Siapa namamu?' }, { jp: 'どうぞよろしく', read: 'douzo yoroshiku', id: 'Mohon bantuannya' },
        { jp: 'いくらですか', read: 'ikura desu ka', id: 'Berapa harganya?' }] }
    ],
    questions: [
      Q('みず artinya?', ['Air', 'Nasi', 'Teh', 'Roti'], 0, 'みず (mizu) = air.'),
      Q('ごはん artinya?', ['Nasi', 'Teh', 'Ikan', 'Air'], 0, 'ごはん (gohan) = nasi / makan.'),
      Q('おちゃ artinya?', ['Teh', 'Susu', 'Kopi', 'Air'], 0, 'おちゃ (ocha) = teh.'),
      Q('はじめまして dipakai saat?', ['Berkenalan', 'Berpamitan', 'Makan', 'Minta maaf'], 0, 'Diucapkan saat pertama bertemu.'),
      Q('Cara bertanya harga?', ['いくらですか', 'おなまえは', 'ありがとう', 'さようなら'], 0, 'いくらですか = berapa harganya?'),
      Q('"Saya Budi" dalam bahasa Jepang?', ['Watashi wa Budi desu', 'Ikura desu ka', 'Ohayou', 'Sayounara'], 0, 'Pola: わたしは (nama) です.'),
      Q('さかな artinya?', ['Ikan', 'Daging', 'Sayur', 'Buah'], 0, 'さかな (sakana) = ikan.'),
      Q('おなまえは？ artinya?', ['Siapa namamu?', 'Berapa harganya?', 'Dari mana?', 'Apa kabar?'], 0, 'Dipakai untuk menanyakan nama.'),
      Q('パン artinya?', ['Roti', 'Nasi', 'Mie', 'Susu'], 0, 'パン (pan) = roti.'),
      Q('どうぞよろしく artinya?', ['Mohon bantuannya', 'Selamat jalan', 'Terima kasih', 'Maaf'], 0, 'Diucapkan setelah berkenalan.')
    ]
  },
  pro: {
    slides: [
      { title: 'Kanji alam (1)', narasi: 'Kita mulai dari kanji dasar tentang alam.', items: [
        { jp: '日', read: 'nichi / hi', id: 'Matahari, hari' }, { jp: '月', read: 'getsu / tsuki', id: 'Bulan' }, { jp: '火', read: 'ka / hi', id: 'Api' },
        { jp: '水', read: 'sui / mizu', id: 'Air' }, { jp: '木', read: 'moku / ki', id: 'Pohon' }] },
      { title: 'Kanji alam & tubuh (2)', narasi: 'Lanjut dengan gunung, sungai, orang, mulut, dan mata.', items: [
        { jp: '山', read: 'san / yama', id: 'Gunung' }, { jp: '川', read: 'sen / kawa', id: 'Sungai' }, { jp: '人', read: 'jin / hito', id: 'Orang' },
        { jp: '口', read: 'kou / kuchi', id: 'Mulut' }, { jp: '目', read: 'moku / me', id: 'Mata' }] }
    ],
    questions: [
      Q('日 artinya?', ['Matahari / hari', 'Bulan', 'Api', 'Air'], 0, '日 = matahari, hari.'),
      Q('月 artinya?', ['Bulan', 'Pohon', 'Gunung', 'Orang'], 0, '月 = bulan.'),
      Q('火 artinya?', ['Api', 'Air', 'Pohon', 'Sungai'], 0, '火 = api.'),
      Q('Bacaan kunyomi 水?', ['mizu', 'hi', 'ki', 'yama'], 0, '水 dibaca mizu.'),
      Q('木 artinya?', ['Pohon', 'Gunung', 'Mata', 'Mulut'], 0, '木 = pohon.'),
      Q('Bacaan kunyomi 山?', ['yama', 'kawa', 'hito', 'me'], 0, '山 dibaca yama.'),
      Q('川 artinya?', ['Sungai', 'Gunung', 'Api', 'Bulan'], 0, '川 = sungai.'),
      Q('Bacaan kunyomi 人?', ['hito', 'kuchi', 'me', 'ki'], 0, '人 dibaca hito.'),
      Q('口 artinya?', ['Mulut', 'Mata', 'Tangan', 'Kaki'], 0, '口 = mulut.'),
      Q('Bacaan kunyomi 目?', ['me', 'kuchi', 'hi', 'ki'], 0, '目 dibaca me.')
    ]
  }
};
