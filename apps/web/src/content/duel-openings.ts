import type { DUEL_LETTERS } from '@/lib/duels/shared';

// Six selections per starting letter, in reading order. Keep the text, rhyme and
// attribution in the library by referring to the poem slug and one-based position.
export const duelOpenings: Record<(typeof DUEL_LETTERS)[number], [string, number][]> = {
  ا: [
    ['mutanabbi-wa-harra-qalbah', 23], // الخيل والليل والبيداء تعرفني
    ['shabbi-iradat-al-hayat', 1], // إذا الشعب يوما أراد الحياة
    ['abu-tammam-amuriyya', 1], // السيف أصدق أنباء من الكتب
    ['mutanabbi-idha-ghamarta', 1], // إذا غامرت في شرف مروم
    ['mutanabbi-wa-harra-qalbah', 16], // أنا الذي نظر الأعمى إلى أدبي
    ['abu-firas-araka', 1], // أراك عصي الدمع شيمتك الصبر
  ],
  ب: [
    ['kab-banat-suad', 1], // بانت سعاد فقلبي اليوم متبول
    ['abu-tammam-amuriyya', 2], // بيض الصفائح لا سود الصحائف في
    ['jarir-ban-al-khalit', 1], // بان الخليط ولو طوعت ما بانا
    ['abu-al-atahiya-bakaytu-ala-al-shabab', 1], // بكيت على الشباب بدمع عيني
    ['mutanabbi-bima-al-taallul', 1], // بم التعلل لا أهل ولا وطن
    ['hilli-sali-al-rimah', 20], // بيض صنائعنا سود وقائعنا
  ],
  ت: [
    ['samawal-idha-al-maru-lam-yadnas', 3], // تعيرنا أنا قليل عديدنا
    ['abu-al-atahiya-s2-23-199', 5], // ترجو النجاة ولم تسلك مسالكها
    ['shafii-tagharrab-anil-awtan', 1], // تغرب عن الأوطان في طلب العلا
    ['majnun-layla-al-munisa', 1], // تذكرت ليلى والسنين الخواليا
    ['al-shafii-s2-38-93', 1], // تعلم فليس المرء يولد عالما
    ['abu-firas-araka', 53], // تهون علينا في المعالي نفوسنا
  ],
  ث: [
    ['al-mutanabbi-s2-4-70', 3], // ثقال إذا لاقوا خفاف إذا دعوا
    ['shanfara-lamiyyat-al-arab', 11], // ثلاثة أصحاب فؤاد مشيع
    ['jarir-a-tashu-alastum-khayr', 11], // ثقي بالله ليس له شريك
    ['sharif-radi-ya-zabyata-al-ban', 4], // ثم انثنينا إذا ما هزنا طرب
    ['abu-tammam-9-146', 20], // ثلمتهم بالمشرفي وقلما
    ['ibn-hajar-ya-sadu-law-kuntu', 57], // ثم الصلاة على النبي وآله
  ],
  ج: [
    ['ibn-al-khatib-jadaka-al-ghayth', 1], // جادك الغيث إذا الغيث همى
    ['mutanabbi-araqun-ala-araq', 2], // جهد الصبابة أن تكون كما أرى
    ['busiri-burda', 72], // جاءت لدعوته الأشجار ساجدة
    ['antara-muallaqa', 16], // جادت عليه كل بكر حرة
    ['ibn-al-wardi-lamiyya', 26], // جمل المنطق بالنحو فمن
    ['al-qahtani-nuniyya', 283], // جمل زمانك بالسكوت فإنه
  ],
  ح: [
    ['tihami-hukm-al-maniyya', 1], // حكم المنية في البرية جار
    ['abu-al-aswad-al-duali-s2-198-145', 1], // حسدوا الفتى إذ لم ينالوا سعيه
    ['antara-bin-shaddad-s2-42-113', 1], // حكم سيوفك في رقاب العذل
    ['ibn-zaydun-nuniyya', 12], // حالت لفقدكم أيامنا فغدت
    ['rundi-li-kulli-shay', 24], // حتى المحاريب تبكي وهي جامدة
    ['tughrai-lamiyyat-al-ajam', 29], // حب السلامة يثني هم صاحبه
  ],
  خ: [
    ['shabbi-khuliqta-taliqan', 1], // خلقت طليقا كطيف النسيم
    ['hassan-bin-thabit-s2-29-265', 2], // خلقت مبرء من كل عيب
    ['maarri-ghayr-mujdin', 14], // خلق الناس للبقاء فضلت
    ['ali-bin-al-jahm-uyun-al-maha', 14], // خليلي ما أحلى الهوى وأمره
    ['akhtal-khaffa-al-qatin', 1], // خف القطين فراحوا منك أو بكروا
    ['jamil-ala-layta-rayan', 5], // خليلي ما ألقى من الوجد باطن
  ],
  د: [
    ['shafii-da-al-ayyam', 1], // دع الأيام تفعل ما تشاء
    ['ahmad-shawqi-s2-117-224', 20], // دقات قلب المرء قائلة له
    ['abu-nuwas-da-anka-lawmi', 1], // دع عنك لومي فإن اللوم إغراء
    ['busiri-burda', 43], // دع ما ادعته النصارى في نبيهم
    ['ibn-zaydun-nuniyya', 43], // دومي على العهد ما دمنا محافظة
    ['shawqi-nakbat-dimashq', 33], // دم الثوار تعرفه فرنسا
  ],
  ذ: [
    ['al-mutanabbi-s2-4-248', 8], // ذو العقل يشقى في النعيم بعقله
    ['al-mutanabbi-s2-4-214', 8], // ذريني أنل ما لا ينال من العلى
    ['urwah-aqilli-alayya-al-lawm', 5], // ذريني أطوف في البلاد لعلني
    ['mutanabbi-la-khayla-indaka', 46], // ذكر الفتى عمره الثاني وحاجته
    ['tihami-hukm-al-maniyya', 86], // ذهب التكرم والوفاء من الورى
    ['shawqi-wulida-al-huda', 19], // ذعرت عروش الظالمين فزلزلت
  ],
  ر: [
    ['zuhayr-muallaqa', 48], // رأيت المنايا خبط عشواء من تصب
    ['hafiz-al-lugha', 1], // رجعت لنفسي فاتهمت حصاتي
    ['shawqi-nahj-al-burda', 1], // ريم على القاع بين البان والعلم
    ['al-shafii-s2-38-101', 1], // رأيت العلم صاحبه كريم
    ['qays-bin-al-khatim-45-5', 1], // رد الخليط الجمال فانصرفوا
    ['mahmud-sami-al-barudi-s2-693-73', 1], // رضيت من الدنيا بما لا أوده
  ],
  ز: [
    ['busti-unwan-al-hikam', 1], // زيادة المرء في دنياه نقصان
    ['umar-layta-hindan', 3], // زعموها سألت جاراتها
    ['shawqi-wulida-al-huda', 27], // زانتك في الخلق العظيم شمائل
    ['busti-unwan-al-hikam', 5], // زع الفؤاد عن الدنيا وزينتها
    ['maarri-ghayr-mujdin', 54], // زحل أشرف الكواكب دارا
    ['azri-zara-wal-laylu-mudhin', 1], // زار والليل مؤذن بالرحيل
  ],
  س: [
    ['tarafa-muallaqa', 111], // ستبدي لك الأيام ما كنت جاهلا
    ['abu-firas-araka', 48], // سيذكرني قومي إذا جد جدهم
    ['zuhayr-muallaqa', 46], // سئمت تكاليف الحياة ومن يعش
    ['shawqi-salu-qalbi', 1], // سلوا قلبي غداة سلا وثابا
    ['abu-al-qasim-al-shabbi-s2-817-1', 1], // سأعيش رغم الداء والأعداء
    ['al-shafii-s2-38-14', 2], // سافر تجد عوضا عمن تفارقه
  ],
  ش: [
    ['al-shafii-s2-38-62', 1], // شكوت إلى وكيع سوء حفظي
    ['mutanabbi-wa-harra-qalbah', 35], // شر البلاد مكان لا صديق به
    ['ibn-al-farid-khamriyya', 1], // شربنا على ذكر الحبيب مدامة
    ['al-mutanabbi-s2-4-214', 34], // شجاع كأن الحرب عاشقة له
    ['al-sharif-al-radi-68-155', 1], // شقيت منك بالعلاء الأعادي
    ['kab-banat-suad', 55], // شم العرانين أبطال لبوسهم
  ],
  ص: [
    ['buhturi-suntu-nafsi', 1], // صنت نفسي عما يدنس نفسي
    ['mutanabbi-sahiba-al-nas', 1], // صحب الناس قبلنا ذا الزمانا
    ['shafii-sun-al-nafs', 1], // صن النفس واحملها على ما يزينها
    ['shawqi-nahj-al-burda', 36], // صلاح أمرك للأخلاق مرجعه
    ['mutanabbi-wa-harra-qalbah', 24], // صحبت في الفلوات الوحش منفردا
    ['ahmad-shawqi-s2-117-43', 24], // صبرا على الدهر إن جلت مصائبه
  ],
  ض: [
    ['al-shafii-s2-38-25', 2], // ضاقت فلما استحكمت حلقاتها
    ['maarri-ghayr-mujdin', 16], // ضجعة الموت رقدة يستريح ال
    ['mutanabbi-ala-qadr', 25], // ضممت جناحيهم على القلب ضمة
    ['abu-tammam-amuriyya', 28], // ضوء من النار والظلماء عاكفة
    ['barudi-kashf-al-ghumma', 37], // ضاءت به غرة الإثنين وابتسمت
    ['ibn-al-khatib-jadaka-al-ghayth', 19], // ضاق عن وجدي بكم رحب الفضا
  ],
  ط: [
    ['tihami-hukm-al-maniyya', 3], // طبعت على كدر وأنت تريدها
    ['al-khansa-s2-16-15', 3], // طويل النجاد رفيع العماد
    ['al-mutanabbi-s2-4-19', 6], // طوى الجزيرة حتى جاءني خبر
    ['tughrai-lamiyyat-al-ajam', 6], // طال اغترابي حتى حن راحلتي
    ['barudi-ayada-al-manun', 44], // طبعوا على حسد فأنت تراهم
    ['al-qahtani-nuniyya', 6], // طهر به قلبي وصف سريرتي
  ],
  ظ: [
    ['busiri-burda', 29], // ظلمت سنة من أحيا الظلام إلى
    ['al-busiri-s2-790-32', 68], // ظنوا الحمام وظنوا العنكبوت على
    ['abu-al-qasim-al-shabbi-s2-817-31', 32], // ظمئت إلى النور فوق الغصون
    ['zuhayr-muallaqa', 15], // ظهرن من السوبان ثم جزعنه
    ['hassan-bi-tayba-rasm', 7], // ظللت بها أبكي الرسول فأسعدت
    ['amr-bin-kulthum-muallaqa', 90], // ظعائن من بني جشم بن بكر
  ],
  ع: [
    ['mutanabbi-ala-qadr', 1], // على قدر أهل العزم تأتي العزائم
    ['mutanabbi-idun-bi-ayyati-hal', 1], // عيد بأية حال عدت يا عيد
    ['ali-bin-al-jahm-uyun-al-maha', 1], // عيون المها بين الرصافة والجسر
    ['labid-muallaqa', 1], // عفت الديار محلها فمقامها
    ['al-mutanabbi-s2-4-60', 26], // عش عزيزا أو مت وأنت كريم
    ['abu-al-hasan-al-anbari-uluwwun-fi-al-hayat', 1], // علو في الحياة وفي الممات
  ],
  غ: [
    ['maarri-ghayr-mujdin', 1], // غير مجد في ملتي واعتقادي
    ['imru-al-qays-muallaqa', 36], // غدائرها مستشزرات إلى العلا
    ['ibn-zaydun-nuniyya', 5], // غيظ العدى من تساقينا الهوى فدعوا
    ['tughrai-lamiyyat-al-ajam', 40], // غالى بنفسي عرفاني بقيمتها
    ['ibn-al-wardi-lamiyya', 65], // غب وزر غبا تزد حبا فمن
    ['tughrai-lamiyyat-al-ajam', 50], // غاض الوفاء وفاض الغدر وانفرجت
  ],
  ف: [
    ['al-nabigha-al-dhubyani-s2-48-3', 10], // فإنك شمس والملوك كواكب
    ['al-mutanabbi-s2-4-247', 1], // فطعم الموت في أمر صغير
    ['al-shafii-s2-38-71', 2], // ففي الناس أبدال وفي الترك راحة
    ['mutamid-fima-mada', 1], // فيما مضى كنت بالأعياد مسرورا
    ['al-shammakh-al-dhubyani-101-2', 25], // فتى يملأ الشيزى ويروي سنانه
    ['yaziji-fi-rawdat-al-ward', 1], // في روضة الورد قامت وردة العرب
  ],
  ق: [
    ['imru-al-qays-muallaqa', 1], // قفا نبك من ذكرى حبيب ومنزل
    ['shawqi-qum-lil-muallim', 1], // قم للمعلم وفه التبجيلا
    ['al-khansa-s2-16-26', 1], // قذى بعينك أم بالعين عوار
    ['ibn-al-wardi-lamiyya', 46], // قيمة الإنسان ما يحسنه
    ['ahmad-shawqi-s2-117-687', 1], // قف دون رأيك في الحياة مجاهدا
    ['barudi-jawazta-fi-al-lawm', 9], // قالوا تعلق بأخرى كى تذود بها
  ],
  ك: [
    ['abu-tammam-al-bayn-jarraani', 4], // كم منزل في الأرض يألفه الفتى
    ['kab-banat-suad', 38], // كل ابن أنثى وإن طالت سلامته
    ['al-nabigha-al-dhubyani-s2-48-1', 1], // كليني لهم يا أميمة ناصب
    ['busiri-hamziyya', 1], // كيف ترقى رقيك الأنبياء
    ['al-mutanabbi-s2-4-60', 1], // كم قتيل كما قتلت شهيد
    ['hafiz-ibrahim-s2-126-169', 1], // كم ذا يكابد عاشق ويلاقي
  ],
  ل: [
    ['rundi-li-kulli-shay', 1], // لكل شيء إذا ما تم نقصان
    ['tarafa-muallaqa', 1], // لخولة أطلال ببرقة ثهمد
    ['antara-bin-shaddad-s2-42-113', 21], // لا تسقني ماء الحياة بذلة
    ['abu-al-aswad-al-duali-s2-198-145', 9], // لا تنه عن خلق وتأتي مثله
    ['mutanabbi-la-khayla-indaka', 43], // لولا المشقة ساد الناس كلهم
    ['antara-bin-shaddad-s2-42-43', 1], // لا يحمل الحقد من تعلو به الرتب
  ],
  م: [
    ['abu-al-atahiya-s2-23-437', 9], // ما كل ما يتمنى المرء يدركه
    ['imru-al-qays-muallaqa', 50], // مكر مفر مقبل مدبر معا
    ['al-hutayaa-s2-7-20', 17], // من يفعل الخير لا يعدم جوازيه
    ['amr-bin-kulthum-s2-31-34', 16], // ملأنا البر حتى ضاق عنا
    ['busiri-burda', 34], // محمد سيد الكونين والثقلين
    ['busti-unwan-al-hikam', 23], // من يزرع الشر يحصد في عواقبه
  ],
  ن: [
    ['shafii-naibu-zamanana', 1], // نعيب زماننا والعيب فينا
    ['abu-tammam-al-bayn-jarraani', 3], // نقل فؤادك حيث شئت من الهوى
    ['mutanabbi-idun-bi-ayyati-hal', 17], // نامت نواطير مصر عن ثعالبها
    ['mutanabbi-araqun-ala-araq', 8], // نبكي على الدنيا وما من معشر
    ['ibn-zaydun-nuniyya', 11], // نكاد حين تناجيكم ضمائرنا
    ['mutanabbi-ala-qadr', 29], // نثرتهم فوق الأحيدب كله
  ],
  ه: [
    ['antara-muallaqa', 1], // هل غادر الشعراء من متردم
    ['farazdaq-hadha-alladhi', 1], // هذا الذي تعرف البطحاء وطأته
    ['antara-muallaqa', 43], // هلا سألت الخيل يا ابنة مالك
    ['rusafi-hiya-al-akhlaq-tanbutu', 1], // هي الاخلاق تنبت كالنبات
    ['ibn-sina-ayniyya-habatat', 1], // هبطت إليك من المحل الأرفع
    ['asha-hamdan-105-17', 1], // هل تعرف الدار عفا رسمها
  ],
  و: [
    ['shawqi-salu-qalbi', 53], // وما نيل المطالب بالتمني
    ['shabbi-iradat-al-hayat', 2], // ولا بد لليل أن ينجلي
    ['tarafa-muallaqa', 86], // وظلم ذوي القربى أشد مضاضة
    ['abu-al-qasim-al-shabbi-s2-817-31', 4], // ومن لا يحب صعود الجبال
    ['al-mutanabbi-s2-4-207', 39], // وإذا أتتك مذمتي من ناقص
    ['al-mutanabbi-s2-4-218', 6], // وإذا كانت النفوس كبارا
  ],
  ي: [
    ['antara-muallaqa', 2], // يا دار عبلة بالجواء تكلمي
    ['mutanabbi-wa-harra-qalbah', 12], // يا أعدل الناس إلا في معاملتي
    ['mutanabbi-wa-harra-qalbah', 25], // يا من يعز علينا أن نفارقهم
    ['husri-ya-layl-al-sabb', 1], // يا ليل الصب متى غده
    ['al-shafii-s2-38-8', 1], // يخاطبني السفيه بكل قبح
    ['antara-muallaqa', 66], // يدعون عنتر والرماح كأنها
  ],
};
