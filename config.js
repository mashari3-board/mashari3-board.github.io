// إعدادات اللوحة. هذا الملف الوحيد الذي تحتاج تعديله.
// ما دام apiKey فارغاً، تعمل اللوحة في «وضع التجربة» وتحفظ في المتصفح فقط.
window.BOARD_CONFIG = {
  // 1) الصق هنا إعدادات Firebase
  //    (Firebase console > Project settings > General > Your apps > SDK setup and configuration > Config)
  firebase: {
    apiKey: "AIzaSyA_TP7nT80R6g6Nbki7NStdev0dgqxMrMM",
    authDomain: "mashari3-56479.firebaseapp.com",
    projectId: "mashari3-56479",
    appId: "1:1036553896251:web:f945492e17ad3574eab71e"
  },

  // 2) البريدان اللذان ستنشئهما في Firebase > Authentication > Users
  //    لا يُرسل لهما أي بريد، هما مجرد اسمي دخول. كلمة سر كل واحد = «الرمز» الذي يُكتب في شاشة الدخول.
  //    إذا غيّرتهما هنا، غيّرهما أيضاً في firestore.rules
  ownerEmail: "owner@mashari3.app",
  mentorEmail: "mentor@mashari3.app"
};
