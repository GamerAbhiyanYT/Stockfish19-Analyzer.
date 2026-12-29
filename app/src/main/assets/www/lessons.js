// Copyright (C) 2026 GamerAbhiyan — GPL-3.0-or-later. Teks pelajaran: [English, Indonesia].
(function () {
  var S = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  // Langkah: [fen, teksEN, teksID, demo (SAN), tugas (SAN)]
  function L(id, cat, en, idn, steps) {
    return { id: id, cat: cat, title: [en, idn], steps: steps.map(function (s) { return { fen: s[0] || S, text: [s[1], s[2]], demo: s[3] || '', task: s[4] || '' }; }) };
  }
  function line(id, cat, en, idn, moves, e, i) { return L(id, cat, en, idn, [[S, e, i, moves]]); }
  window.LESSONS = [
    L('pawn', 0, 'The pawn', 'Pion', [
      ['4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'A pawn moves straight forward one square, or two from its starting square. Push it to e4.', 'Pion maju lurus satu petak, atau dua dari petak awalnya. Majukan ke e4.', '', 'e4'],
      ['4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'Pawns capture one square diagonally. Take the black pawn.', 'Pion memakan satu petak secara diagonal. Makan pion hitam.', '', 'exd5'],
      ['4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', 'En passant: when an enemy pawn jumps two squares beside yours, you may capture it as if it moved one. Press Next, then capture.', 'En passant: bila pion lawan melompat dua petak ke samping pionmu, kamu boleh memakannya seolah ia maju satu. Tekan Lanjut, lalu makan.', 'd5', 'exd6'],
      ['8/4P3/8/8/8/2k5/8/4K3 w - - 0 1', 'A pawn reaching the last rank is promoted. Make a queen.', 'Pion yang sampai baris terakhir dipromosikan. Jadikan menteri.', '', 'e8=Q']]),
    L('knight', 0, 'The knight', 'Kuda', [
      ['4k3/8/8/8/8/8/8/1N2K3 w - - 0 1', 'The knight moves in an L: two squares one way, one square sideways. It can jump over pieces. Go to c3.', 'Kuda bergerak huruf L: dua petak lalu satu ke samping, dan boleh melompati bidak. Pindah ke c3.', '', 'Nc3']]),
    L('bishop', 0, 'The bishop', 'Gajah', [
      ['4k3/8/8/8/8/8/8/2B1K3 w - - 0 1', 'The bishop moves diagonally any distance and always stays on one colour. Go to g5.', 'Gajah bergerak diagonal sejauh apa pun dan selalu di satu warna petak. Pindah ke g5.', '', 'Bg5']]),
    L('rook', 0, 'The rook', 'Benteng', [
      ['4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'The rook moves in straight lines. Go to a7.', 'Benteng bergerak lurus. Pindah ke a7.', '', 'Ra7']]),
    L('queen', 0, 'The queen and piece values', 'Menteri dan nilai bidak', [
      ['4k3/8/8/8/8/8/8/3QK3 w - - 0 1', 'The queen moves like a rook or a bishop. Rough values: pawn 1, knight 3, bishop 3, rook 5, queen 9. Go to h5.', 'Menteri bergerak seperti benteng atau gajah. Nilai kasar: pion 1, kuda 3, gajah 3, benteng 5, menteri 9. Pindah ke h5.', '', 'Qh5+']]),
    L('king', 0, 'The king and castling', 'Raja dan rokade', [
      ['r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', 'The king moves one square. Castling moves it two squares toward a rook. It is not allowed if either piece has moved, or the king is in or passes through check. Castle short.', 'Raja bergerak satu petak. Rokade memindahkannya dua petak ke arah benteng. Tidak boleh bila keduanya sudah pernah bergerak, atau raja sedang/melewati skak. Rokade pendek.', '', 'O-O']]),
    L('mate', 0, 'Check, mate and stalemate', 'Skak, skakmat, dan remis pat', [
      ['7k/8/5K2/8/8/8/6Q1/8 w - - 0 1', 'Checkmate: the king is attacked and cannot escape. Deliver mate with the queen.', 'Skakmat: raja diserang dan tidak bisa lolos. Skakmat dengan menteri.', '', 'Qg7#'],
      ['7k/8/8/6Q1/8/8/8/K7 w - - 0 1', 'Stalemate is a draw: the side to move is not in check but has no legal move. Press Next to see the mistake Qg6.', 'Pat itu remis: pihak yang jalan tidak diskak tetapi tidak punya langkah sah. Tekan Lanjut untuk melihat kesalahan Qg6.', 'Qg6']]),

    L('fork', 1, 'Fork', 'Garpu (fork)', [['r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', 'A fork attacks two pieces at once. Fork the king and the rook.', 'Garpu menyerang dua bidak sekaligus. Garpu raja dan benteng.', '', 'Nc7+']]),
    L('pin', 1, 'Pin', 'Pin (paku)', [['4k3/8/2q5/8/8/8/8/4KB2 w - - 0 1', 'A pinned piece cannot move without exposing a more valuable one. Pin the queen to the king.', 'Bidak yang terpaku tidak bisa pergi tanpa membuka bidak yang lebih berharga. Paku menteri ke raja.', '', 'Bb5']]),
    L('skewer', 1, 'Skewer', 'Skewer (tusuk)', [['4q3/8/8/4k3/8/8/8/R6K w - - 0 1', 'A skewer is a reversed pin: the valuable piece is in front and must move. Check along the e-file.', 'Skewer kebalikan pin: bidak berharga di depan dan harus minggir. Skak di lajur e.', '', 'Re1+']]),
    L('discover', 1, 'Discovered attack', 'Serangan terbuka', [['4k3/3q4/8/8/8/8/4B3/4RK2 w - - 0 1', 'Moving one piece opens the line of another. Move the bishop so it checks with the rook and hits the queen.', 'Memindahkan satu bidak membuka garis bidak lain. Gerakkan gajah agar benteng menskak dan gajah mengancam menteri.', '', 'Bb5']]),
    L('backrank', 1, 'Back-rank mate', 'Mat baris belakang', [['6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'A king trapped behind its own pawns can be mated on the last rank.', 'Raja yang terkurung pionnya sendiri bisa dimat di baris terakhir.', '', 'Rd8#']]),
    L('scholar', 1, 'Quick mates and how to avoid them', 'Mat cepat dan cara menghindarinya', [
      [S, 'Scholar’s mate targets f7. Watch the moves, and defend early with ...g6 or ...Qe7.', 'Scholar’s mate mengincar f7. Perhatikan langkahnya, dan bertahan lebih awal dengan ...g6 atau ...Qe7.', 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'],
      [S, 'Fool’s mate: never open the diagonal to your king with f3 and g4.', 'Fool’s mate: jangan buka diagonal rajamu dengan f3 dan g4.', 'f3 e5 g4 Qh4#']]),

    line('principles', 2, 'Opening principles', 'Prinsip pembukaan', 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6', 'Control the centre, develop knights and bishops, castle early, and do not move the same piece twice without a reason.', 'Kuasai pusat, kembangkan kuda dan gajah, rokade lebih awal, dan jangan menggerakkan bidak yang sama dua kali tanpa alasan.'),
    line('italian', 2, 'Italian Game', 'Pembukaan Italia', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3', 'The bishop aims at f7. White prepares to build a strong centre.', 'Gajah membidik f7. Putih menyiapkan pusat yang kuat.'),
    line('ruy', 2, 'Ruy Lopez', 'Ruy Lopez', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7', 'White pressures the knight that defends e5.', 'Putih menekan kuda yang menjaga e5.'),
    line('sicilian', 2, 'Sicilian Defence', 'Pertahanan Sisilia', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3', 'Black fights for d4 with a side pawn and gets an unbalanced game.', 'Hitam memperebutkan d4 dengan pion samping dan mendapat posisi tidak seimbang.'),
    line('french', 2, 'French Defence', 'Pertahanan Prancis', 'e4 e6 d4 d5 Nc3 Nf6', 'Solid: Black challenges e4 at once, but the c8 bishop is harder to develop.', 'Kokoh: Hitam langsung menantang e4, tetapi gajah c8 sulit berkembang.'),
    line('caro', 2, 'Caro-Kann Defence', 'Pertahanan Caro-Kann', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', 'Like the French, but the light-squared bishop gets out.', 'Mirip Prancis, tetapi gajah petak putih bisa keluar.'),
    line('london', 2, 'London System', 'Sistem London', 'd4 d5 Nf3 Nf6 Bf4 e6 e3 c5 c3', 'An easy setup to learn: bishop to f4, then e3 and c3.', 'Susunan yang mudah dipelajari: gajah ke f4, lalu e3 dan c3.'),
    line('kid', 2, 'King’s Indian Defence', 'Pertahanan India Raja', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O', 'Black lets White build a centre, then strikes at it.', 'Hitam membiarkan Putih membangun pusat, lalu menyerangnya.'),

    line('qg', 3, 'Queen’s Gambit', 'Queen’s Gambit', 'd4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5 Qf3', 'White offers the c-pawn for the centre. Holding on to it is risky for Black.', 'Putih menawarkan pion c demi pusat. Mempertahankannya berisiko bagi Hitam.'),
    line('kg', 3, 'King’s Gambit', 'King’s Gambit', 'e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5', 'White gives a pawn for fast attack and the f-file. Sharp for both sides.', 'Putih memberi pion demi serangan cepat dan lajur f. Tajam bagi kedua pihak.'),
    line('evans', 3, 'Evans Gambit', 'Evans Gambit', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4', 'A wing pawn buys time to build the centre.', 'Pion sayap ditukar dengan tempo untuk membangun pusat.'),
    line('danish', 3, 'Danish Gambit', 'Danish Gambit', 'e4 e5 d4 exd4 c3 dxc3 Bc4 cxb2 Bxb2', 'Two pawns for two raking bishops. Black can return material with ...d5.', 'Dua pion demi dua gajah yang tajam. Hitam bisa mengembalikan materi dengan ...d5.'),
    line('morra', 3, 'Smith-Morra Gambit', 'Smith-Morra Gambit', 'e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 d6 Bc4', 'Against the Sicilian: a pawn for open c and d files.', 'Melawan Sisilia: satu pion demi lajur c dan d yang terbuka.'),

    L('kq', 4, 'Mate with queen and rook', 'Mat dengan menteri dan benteng', [
      ['7k/8/5K2/8/8/8/6Q1/8 w - - 0 1', 'Push the king to the edge, bring your own king close, then mate.', 'Desak raja ke pinggir, dekatkan rajamu, lalu mat.', '', 'Qg7#'],
      ['7k/8/6K1/8/8/8/8/R7 w - - 0 1', 'With a rook the kings face each other and the rook checks from the side.', 'Dengan benteng, kedua raja berhadapan lalu benteng menskak dari samping.', '', 'Ra8#']]),
    L('kp', 4, 'King and pawn', 'Raja dan pion', [
      ['4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', 'With your king two ranks ahead of the pawn, or on the sixth in front of it, the pawn usually queens. Lead with the king.', 'Bila rajamu di depan pion, apalagi di baris keenam, pion biasanya bisa promosi. Majukan raja lebih dulu.', 'Kd6 Kd8 e6 Ke8 e7 Kf7 Kd7'],
      ['8/8/8/7P/8/8/k7/7K w - - 0 1', 'Rule of the square: if the defending king cannot step into the pawn’s square, the pawn queens alone.', 'Aturan kotak: bila raja bertahan tidak bisa masuk ke kotak pion, pion promosi sendiri.', 'h6 Kb3 h7 Kc4 h8=Q+']])
  ];
  window.LESSON_CATS = [['Basics', 'Dasar'], ['Tactics', 'Taktik'], ['Openings', 'Pembukaan'], ['Gambits', 'Gambit'], ['Endgames', 'Akhir permainan']];
})();
