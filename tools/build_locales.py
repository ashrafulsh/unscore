import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KEYS = """name description shortcut voice removed preview strength light otherTabs cleanFile private untitled always
stateCleaning stateIdle stateOff stateNone stateUnsupported
hintBlocked hintReload hintWaiting hintPermission hintFailed playerOn playerOff
fileTitle fileIntro fileChoose fileDrop fileSave fileWorking fileDone fileCancel fileTooLong fileUnreadable filePlayHint""".split()

TEXT = {
    "en": [
        "Unscore: Remove Background Music, Keep Voice",
        "Background music remover for YouTube and any site. Mutes music live and keeps the voice. Free, private, no account.",
        "Turn Unscore on or off for this tab",
        "Voice", "Music removed", "Hold to hear the original", "Remove music", "Light mode (uses less CPU, removes less)",
        "Also cleaning in other tabs", "Clean a file", "Nothing leaves your device", "Untitled tab", "Always clean on $1",
        "Removing music", "Ready. Press play", "Off on this site", "Clean this tab", "Unscore can't run on this page",
        "This site locks its audio. Press the button to clean it with tab audio instead.",
        "Unscore was updated. Press the button to reload this page.",
        "Click anywhere on the page to start cleaning.",
        "Allowed. Open Unscore once more to start cleaning this tab.",
        "That didn't work. Reload the page, play the video, then try again.",
        "Unscore is on: music removed", "Unscore is off: original sound",
        "Remove music from a file", "Open a video or audio file. It plays here without the music, and you can save the clean audio.",
        "Choose a file", "or drop it here", "Save clean audio (WAV)", "Cleaning: $1%", "Saved to your downloads", "Cancel",
        "Files longer than 40 minutes can be played here, but not saved.",
        "Your browser can't play this file. Try MP4, WebM, MP3, M4A or WAV.",
        "Press play to hear it without the music.",
    ],
    "bn": [
        "Unscore: ভিডিও থেকে ব্যাকগ্রাউন্ড মিউজিক রিমুভ করুন",
        "YouTube ও যেকোনো সাইটে ব্যাকগ্রাউন্ড মিউজিক বন্ধ করে, কথা রাখে। সরাসরি, ফ্রি, ব্যক্তিগত, অ্যাকাউন্ট ছাড়া।",
        "এই ট্যাবে Unscore চালু বা বন্ধ করুন",
        "কণ্ঠ", "মিউজিক বাদ গেছে", "আসল শব্দ শুনতে চেপে ধরুন", "মিউজিক কমান", "হালকা মোড (CPU কম লাগে, মিউজিক কম কাটে)",
        "অন্য যেসব ট্যাবে চলছে", "ফাইল পরিষ্কার করুন", "কিছুই আপনার ডিভাইসের বাইরে যায় না", "নামহীন ট্যাব", "$1-এ সবসময় চালু রাখুন",
        "মিউজিক বাদ দেওয়া হচ্ছে", "প্রস্তুত। ভিডিও চালান", "এই সাইটে বন্ধ", "এই ট্যাব পরিষ্কার করুন", "এই পেজে Unscore চলে না",
        "এই সাইট অডিও আটকে রাখে। ট্যাবের অডিও দিয়ে পরিষ্কার করতে বোতামটি চাপুন।",
        "Unscore আপডেট হয়েছে। পেজটি রিলোড করতে বোতামটি চাপুন।",
        "শুরু করতে পেজের যেকোনো জায়গায় ক্লিক করুন।",
        "অনুমতি পাওয়া গেছে। শুরু করতে Unscore আরেকবার খুলুন।",
        "কাজ হয়নি। পেজ রিলোড করে ভিডিও চালিয়ে আবার চেষ্টা করুন।",
        "Unscore চালু: মিউজিক বাদ", "Unscore বন্ধ: আসল শব্দ",
        "ফাইল থেকে মিউজিক বাদ দিন", "ভিডিও বা অডিও ফাইল খুলুন। এখানেই মিউজিক ছাড়া চলবে, পরিষ্কার অডিও সেভও করতে পারবেন।",
        "ফাইল বেছে নিন", "অথবা এখানে ছেড়ে দিন", "পরিষ্কার অডিও সেভ করুন (WAV)", "পরিষ্কার হচ্ছে: $1%", "ডাউনলোডে সেভ হয়েছে", "বাতিল",
        "৪০ মিনিটের বড় ফাইল এখানে চালানো যায়, তবে সেভ করা যায় না।",
        "ব্রাউজার এই ফাইল চালাতে পারছে না। MP4, WebM, MP3, M4A বা WAV দিয়ে দেখুন।",
        "মিউজিক ছাড়া শুনতে প্লে চাপুন।",
    ],
    "ar": [
        "Unscore: إزالة الموسيقى من الفيديو مع إبقاء الصوت",
        "إزالة الموسيقى الخلفية من يوتيوب وأي موقع مباشرة مع إبقاء الكلام. مجاني وخاص وبدون حساب.",
        "تشغيل أو إيقاف Unscore في هذا التبويب",
        "الصوت", "الموسيقى المحذوفة", "اضغط مطولًا لسماع الأصل", "إزالة الموسيقى", "الوضع الخفيف (معالج أقل، إزالة أقل)",
        "يعمل أيضًا في تبويبات أخرى", "تنظيف ملف", "لا شيء يغادر جهازك", "تبويب بلا عنوان", "التنظيف دائمًا على $1",
        "جارٍ حذف الموسيقى", "جاهز. شغّل الفيديو", "متوقف على هذا الموقع", "نظّف هذا التبويب", "لا يعمل Unscore في هذه الصفحة",
        "هذا الموقع يقفل الصوت. اضغط الزر لتنظيفه عبر صوت التبويب.",
        "تم تحديث Unscore. اضغط الزر لإعادة تحميل الصفحة.",
        "انقر في أي مكان في الصفحة لبدء التنظيف.",
        "تم السماح. افتح Unscore مرة أخرى لبدء تنظيف هذا التبويب.",
        "لم ينجح ذلك. أعد تحميل الصفحة وشغّل الفيديو ثم حاول مجددًا.",
        "Unscore يعمل: الموسيقى محذوفة", "Unscore متوقف: الصوت الأصلي",
        "إزالة الموسيقى من ملف", "افتح ملف فيديو أو صوت. سيعمل هنا بدون موسيقى، ويمكنك حفظ الصوت النظيف.",
        "اختر ملفًا", "أو أفلته هنا", "حفظ الصوت النظيف (WAV)", "جارٍ التنظيف: $1%", "تم الحفظ في التنزيلات", "إلغاء",
        "الملفات الأطول من 40 دقيقة تعمل هنا، لكن لا يمكن حفظها.",
        "لا يستطيع متصفحك تشغيل هذا الملف. جرّب MP4 أو WebM أو MP3 أو M4A أو WAV.",
        "اضغط تشغيل لسماعه بدون موسيقى.",
    ],
    "ur": [
        "Unscore: ویڈیو سے بیک گراؤنڈ میوزک ہٹائیں",
        "یوٹیوب اور ہر سائٹ پر بیک گراؤنڈ میوزک ہٹائیں، آواز برقرار رکھیں۔ مفت، نجی، بغیر اکاؤنٹ۔",
        "اس ٹیب میں Unscore آن یا آف کریں",
        "آواز", "ہٹائی گئی موسیقی", "اصل سننے کے لیے دبائے رکھیں", "موسیقی ہٹائیں", "ہلکا موڈ (کم CPU، کم صفائی)",
        "دوسرے ٹیبز میں بھی جاری", "فائل صاف کریں", "کچھ بھی آپ کے ڈیوائس سے باہر نہیں جاتا", "بے نام ٹیب", "$1 پر ہمیشہ صاف کریں",
        "موسیقی ہٹائی جا رہی ہے", "تیار۔ ویڈیو چلائیں", "اس سائٹ پر بند", "یہ ٹیب صاف کریں", "Unscore اس صفحے پر نہیں چلتا",
        "یہ سائٹ آڈیو کو لاک رکھتی ہے۔ ٹیب کی آڈیو سے صاف کرنے کے لیے بٹن دبائیں۔",
        "Unscore اپ ڈیٹ ہو گیا ہے۔ صفحہ دوبارہ لوڈ کرنے کے لیے بٹن دبائیں۔",
        "شروع کرنے کے لیے صفحے پر کہیں بھی کلک کریں۔",
        "اجازت مل گئی۔ شروع کرنے کے لیے Unscore ایک بار پھر کھولیں۔",
        "یہ کام نہیں ہوا۔ صفحہ دوبارہ لوڈ کریں، ویڈیو چلائیں اور پھر کوشش کریں۔",
        "Unscore آن ہے: موسیقی ہٹا دی گئی", "Unscore آف ہے: اصل آواز",
        "فائل سے موسیقی ہٹائیں", "ویڈیو یا آڈیو فائل کھولیں۔ یہ یہاں بغیر موسیقی چلے گی اور آپ صاف آڈیو محفوظ کر سکتے ہیں۔",
        "فائل منتخب کریں", "یا یہاں چھوڑیں", "صاف آڈیو محفوظ کریں (WAV)", "صفائی جاری: $1%", "ڈاؤن لوڈز میں محفوظ ہو گئی", "منسوخ کریں",
        "40 منٹ سے لمبی فائلیں یہاں چل سکتی ہیں، محفوظ نہیں ہو سکتیں۔",
        "آپ کا براؤزر یہ فائل نہیں چلا سکتا۔ MP4، WebM، MP3، M4A یا WAV آزمائیں۔",
        "بغیر موسیقی سننے کے لیے پلے دبائیں۔",
    ],
    "id": [
        "Unscore: Hapus Musik Latar, Suara Tetap Ada",
        "Penghapus musik latar untuk YouTube dan situs apa pun. Musik hilang langsung, suara tetap ada. Gratis, privat, tanpa akun.",
        "Nyalakan atau matikan Unscore di tab ini",
        "Suara", "Musik dihapus", "Tahan untuk mendengar aslinya", "Hapus musik", "Mode ringan (CPU lebih hemat, hasil lebih rendah)",
        "Juga aktif di tab lain", "Bersihkan file", "Tidak ada yang keluar dari perangkat Anda", "Tab tanpa judul", "Selalu bersihkan di $1",
        "Menghapus musik", "Siap. Putar videonya", "Mati di situs ini", "Bersihkan tab ini", "Unscore tidak bisa berjalan di halaman ini",
        "Situs ini mengunci audionya. Tekan tombol untuk membersihkannya lewat audio tab.",
        "Unscore telah diperbarui. Tekan tombol untuk memuat ulang halaman.",
        "Klik di mana saja pada halaman untuk mulai.",
        "Diizinkan. Buka Unscore sekali lagi untuk mulai membersihkan tab ini.",
        "Tidak berhasil. Muat ulang halaman, putar videonya, lalu coba lagi.",
        "Unscore aktif: musik dihapus", "Unscore mati: suara asli",
        "Hapus musik dari file", "Buka file video atau audio. File diputar di sini tanpa musik, dan audio bersihnya bisa disimpan.",
        "Pilih file", "atau letakkan di sini", "Simpan audio bersih (WAV)", "Membersihkan: $1%", "Tersimpan di folder unduhan", "Batal",
        "File lebih dari 40 menit bisa diputar di sini, tetapi tidak bisa disimpan.",
        "Browser Anda tidak bisa memutar file ini. Coba MP4, WebM, MP3, M4A, atau WAV.",
        "Tekan putar untuk mendengarnya tanpa musik.",
    ],
    "tr": [
        "Unscore: Arka Plan Müziğini Kaldır, Sesi Koru",
        "YouTube ve her site için arka plan müziği kaldırıcı. Müziği canlı siler, konuşmayı korur. Ücretsiz, gizli, hesapsız.",
        "Bu sekmede Unscore'u aç veya kapat",
        "Ses", "Kaldırılan müzik", "Orijinali duymak için basılı tut", "Müziği kaldır", "Hafif mod (daha az CPU, daha az temizlik)",
        "Diğer sekmelerde de çalışıyor", "Dosya temizle", "Hiçbir şey cihazından çıkmaz", "Adsız sekme", "$1 sitesinde her zaman temizle",
        "Müzik kaldırılıyor", "Hazır. Videoyu oynat", "Bu sitede kapalı", "Bu sekmeyi temizle", "Unscore bu sayfada çalışamaz",
        "Bu site sesini kilitliyor. Sekme sesiyle temizlemek için düğmeye bas.",
        "Unscore güncellendi. Sayfayı yenilemek için düğmeye bas.",
        "Başlamak için sayfada herhangi bir yere tıkla.",
        "İzin verildi. Bu sekmeyi temizlemek için Unscore'u bir kez daha aç.",
        "İşe yaramadı. Sayfayı yenile, videoyu oynat ve tekrar dene.",
        "Unscore açık: müzik kaldırıldı", "Unscore kapalı: orijinal ses",
        "Dosyadan müziği kaldır", "Bir video veya ses dosyası aç. Burada müziksiz çalar, temiz sesi kaydedebilirsin.",
        "Dosya seç", "veya buraya bırak", "Temiz sesi kaydet (WAV)", "Temizleniyor: %$1", "İndirilenlere kaydedildi", "İptal",
        "40 dakikadan uzun dosyalar burada çalınabilir ama kaydedilemez.",
        "Tarayıcın bu dosyayı oynatamıyor. MP4, WebM, MP3, M4A veya WAV dene.",
        "Müziksiz dinlemek için oynata bas.",
    ],
    "hi": [
        "Unscore: वीडियो से बैकग्राउंड म्यूज़िक हटाएं",
        "YouTube और हर साइट पर बैकग्राउंड म्यूज़िक हटाएं, आवाज़ रखें। लाइव, मुफ़्त, निजी, बिना अकाउंट।",
        "इस टैब में Unscore चालू या बंद करें",
        "आवाज़", "हटाया गया संगीत", "असली आवाज़ सुनने के लिए दबाए रखें", "संगीत हटाएं", "हल्का मोड (कम CPU, कम सफ़ाई)",
        "दूसरे टैब में भी चालू", "फ़ाइल साफ़ करें", "कुछ भी आपके डिवाइस से बाहर नहीं जाता", "बिना नाम का टैब", "$1 पर हमेशा साफ़ करें",
        "संगीत हटाया जा रहा है", "तैयार। वीडियो चलाएं", "इस साइट पर बंद", "यह टैब साफ़ करें", "Unscore इस पेज पर नहीं चल सकता",
        "यह साइट अपना ऑडियो लॉक रखती है। टैब के ऑडियो से साफ़ करने के लिए बटन दबाएं।",
        "Unscore अपडेट हो गया है। पेज रीलोड करने के लिए बटन दबाएं।",
        "शुरू करने के लिए पेज पर कहीं भी क्लिक करें।",
        "अनुमति मिल गई। शुरू करने के लिए Unscore एक बार फिर खोलें।",
        "काम नहीं हुआ। पेज रीलोड करें, वीडियो चलाएं और फिर कोशिश करें।",
        "Unscore चालू: संगीत हटाया गया", "Unscore बंद: असली आवाज़",
        "फ़ाइल से संगीत हटाएं", "वीडियो या ऑडियो फ़ाइल खोलें। यह यहीं बिना संगीत के चलेगी, और आप साफ़ ऑडियो सेव कर सकते हैं।",
        "फ़ाइल चुनें", "या यहां छोड़ें", "साफ़ ऑडियो सेव करें (WAV)", "साफ़ हो रहा है: $1%", "डाउनलोड में सेव हो गया", "रद्द करें",
        "40 मिनट से लंबी फ़ाइलें यहां चल सकती हैं, पर सेव नहीं हो सकतीं।",
        "आपका ब्राउज़र यह फ़ाइल नहीं चला सकता। MP4, WebM, MP3, M4A या WAV आज़माएं।",
        "बिना संगीत के सुनने के लिए प्ले दबाएं।",
    ],
}

for language, values in TEXT.items():
    assert len(values) == len(KEYS), (language, len(values), len(KEYS))
    entries = dict(zip(KEYS, values))
    assert len(entries["name"]) <= 75, (language, len(entries["name"]))
    assert len(entries["description"]) <= 132, (language, len(entries["description"]))
    messages = {}
    for key, value in entries.items():
        if "$1" in value:
            value = value.replace("%$1", "%$VALUE$").replace("$1%", "$VALUE$%").replace("$1", "$VALUE$")
            messages[key] = {"message": value, "placeholders": {"value": {"content": "$1"}}}
        else:
            messages[key] = {"message": value}
    target = ROOT / f"extension/_locales/{language}/messages.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(messages, ensure_ascii=False, indent=2) + "\n")
print(len(TEXT), "languages,", len(KEYS), "messages each")
