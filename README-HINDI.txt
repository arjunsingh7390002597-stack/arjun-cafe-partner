ARJUN CAFE PARTNER APP — v1.0

इस ZIP में:
- मोबाइल फ्रेंडली Black & Gold Partner Dashboard
- अपना ऐप नाम और लोगो बदलने की सुविधा
- Online / Offline स्विच
- Menu: डिश जोड़ें, रेट बदलें, उपलब्ध/बंद करें, हटाएँ
- Order: Accept / Reject / Preparing / Ready / Completed
- नए ऑर्डर की आवाज और ब्राउज़र नोटिफिकेशन (ऐप खुला रहने पर)
- पुराने ऑर्डर और आज की बिक्री
- Customer App के लिए भविष्य का API endpoint: POST /api/incoming-order

महत्वपूर्ण:
1. यह पूरा source package है, APK नहीं।
2. इसे ऑनलाइन चलाने के लिए Railway पर Node.js service और PostgreSQL database चाहिए।
3. DATABASE_URL मिलने पर डेटा PostgreSQL में सेव होगा। बिना DATABASE_URL के डेटा केवल अस्थायी memory में रहेगा।
4. अभी Customer App इससे कनेक्ट नहीं है — आपकी इच्छा के अनुसार कनेक्शन आखिरी चरण में होगा।
5. Customer App integration के लिए ORDER_INTAKE_KEY environment variable सेट करना होगा और सुरक्षित key केवल server पर रखनी होगी।
6. Notification/sound के लिए Partner dashboard खुला होना और ब्राउज़र/फोन की अनुमति होना जरूरी है; बंद ऐप में भरोसेमंद background push के लिए अगली deployment/configuration में Web Push setup चाहिए।

Railway deploy:
- इस ZIP को extract करके GitHub repository में upload करें या Railway source के रूप में deploy करें।
- Node 20+ और PostgreSQL जोड़ें।
- Railway DATABASE_URL अपने-आप inject करता है।
- Start command: npm start