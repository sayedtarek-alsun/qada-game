/* قعدة — إعداد سيرفرات الـICE (STUN)
   ملاحظة مهمة (٢٢ ديسمبر ٢٠٢٦): سيرفر openrelay.metered.ca اللي كان مستخدم قبل كده
   بقى ميت — الدومين بقى بيرجع 192.0.2.1 (عنوان وهمي) ومالوش أي استجابة، فشلنا نلاقي
   منه relay candidate من أي شبكة. سيبه بره لحد ما يبقى عندنا سيرفر TURN شغال بحساب.
   من غير TURN، الاتصال الصوتي لازم يكون مباشر بين اللاعبين (نفس الواي فاي بيلاقي
   بعضه على طول). أول ما يبقى عندنا TURN، بيتحط هنا في iceServers وبس. */
window.QADA_TURN = {
  enabled: true,
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ]
};
