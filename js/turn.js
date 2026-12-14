/* قعدة — إعداد سيرفرات الـICE (STUN + TURN)
   الملف ده هو المكان الوحيد اللي بيتظبط فيه الـTURN.
   اللي مكتوب تحت دي بيانات Open Relay العامة (Metered) — مش سر ومش مفتاح حساب،
   منشورة على موقعهم للاستخدام المجاني المحدود. لو جبنا حساب خاص بنا، بنستبدل
   السطور دي بمصفوفة iceServers اللي بترجع من السيرفر (بيانات مؤقتة) ومش بنكتب
   أي سر هنا. */
window.QADA_TURN = {
  enabled: true,
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    {
      urls: [
        'turn:openrelay.metered.ca:80',
        'turn:openrelay.metered.ca:443',
        'turn:openrelay.metered.ca:443?transport=tcp',
        'turns:openrelay.metered.ca:443?transport=tcp'
      ],
      username: 'openrelayproject',
      credential: 'openrelayproject'
    }
  ]
};
