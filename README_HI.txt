ARJUN CAFE PARTNER — MASTER PACKAGE

फोल्डर संरचना:
- Dockerfile (मुख्य)
- railway.json
- public/ (ग्राहक/पार्टनर डैशबोर्ड)
- server/ (API backend)

DEPLOY:
1. GitHub repository में ZIP को extract करके उसकी पूरी सामग्री उसी संरचना में अपलोड करें।
2. Railway में इसी GitHub repository को service के रूप में deploy करें।
3. Railway Variables में:
   DATABASE_URL = Railway Postgres service का DATABASE_URL reference
   SERVER_ADMIN_PIN = अपना निजी admin PIN (किसी से साझा न करें)
   JWT_SECRET = लंबा, random secret
4. Deploy करें और https://YOUR-RAILWAY-DOMAIN/health खोलकर {"status":"ok"} जाँचें।
5. Partner dashboard खोलें और SERVER_ADMIN_PIN से login करें।

CUSTOMER APP:
POST /api/orders
Header: X-Public-App-ID: ARJUN-CAFE-PARTNER
JSON body: customer_name, phone, address, items, total

महत्वपूर्ण:
- यह source package है; Railway पर deploy और वास्तविक order end-to-end test होने तक live/working न मानें।
- Customer App को API URL और public ID के साथ अलग से configure करना होगा।
- SERVER_ADMIN_PIN और JWT_SECRET को GitHub या customer-side HTML में कभी न डालें।
- इस starter package में staff-specific login/permissions, rate limiting, push notifications, automated backups और image hosting शामिल नहीं हैं।
