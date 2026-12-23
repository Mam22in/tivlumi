'use strict';
// The whole product is described here: features (what can be switched on or off) and the records each one keeps.
// Labels are always [English, French, Arabic].
const L=s=>s.split('|');

// Shared field dictionary: key -> type, labels. Types: text long int num money date time month bool email phone url sel:<options> ref:<entity>
const fields={};
const defineFields=(type,lines)=>{for(const line of lines.trim().split('\n')){const [key,...labels]=line.trim().split('|');fields[key]={key,type,labels};}};
defineFields('text',`
name|Name|Nom|الاسم
nameAr|Name in Arabic|Nom en arabe|الاسم بالعربية
title|Title|Titre|العنوان
code|Code|Code|الرمز
nationalId|National / ministry ID|Identifiant national / ministère|الرقم الوطني / الوزاري
birthPlace|Place of birth|Lieu de naissance|مكان الميلاد
nationality|Nationality|Nationalité|الجنسية
address|Address|Adresse|العنوان السكني
city|City|Ville|المدينة
occupation|Occupation|Profession|المهنة
previousSchool|Previous school|École précédente|المدرسة السابقة
language|Language|Langue|اللغة
bloodGroup|Blood group|Groupe sanguin|فصيلة الدم
doctor|Doctor|Médecin|الطبيب
reference|Reference|Référence|المرجع
author|Author|Auteur|المؤلف
isbn|ISBN|ISBN|ISBN
publisher|Publisher|Éditeur|الناشر
category|Category|Catégorie|الفئة
location|Location|Emplacement|الموقع
plate|Plate number|Immatriculation|رقم اللوحة
make|Make and model|Marque et modèle|الطراز
licence|Licence number|Numéro de permis|رقم الرخصة
area|Area|Zone|المنطقة
unit|Unit|Unité|الوحدة
serial|Serial number|Numéro de série|الرقم التسلسلي
qualification|Qualification|Diplôme|المؤهل
position|Position|Poste|المنصب
taxId|Tax ID|Identifiant fiscal|الرقم الجبائي
socialId|Social security number|Numéro de sécurité sociale|رقم الضمان الاجتماعي
bank|Bank|Banque|البنك
account|Account|Compte|الحساب
person|Person|Personne|الشخص
contact|Contact person|Personne à contacter|جهة الاتصال
source|Source|Source|المصدر
size|Size|Taille|المقاس
surah|Surah|Sourate|السورة
verses|Verses|Versets|الآيات
sender|Sender|Expéditeur|المرسل
recipient|Recipient|Destinataire|المستلم
policy|Policy number|Numéro de police|رقم الوثيقة
company|Organisation|Organisme|المؤسسة
relation|Relationship|Lien de parenté|صلة القرابة
seat|Seat|Place|المقعد
`);
defineFields('long',`
notes|Notes|Remarques|ملاحظات
description|Description|Description|الوصف
allergies|Allergies|Allergies|الحساسية
conditions|Medical conditions|Antécédents médicaux|الحالات المرضية
medication|Medication|Médicaments|الأدوية
body|Text|Texte|النص
action|Action taken|Mesure prise|الإجراء المتخذ
objectives|Objectives|Objectifs|الأهداف
resources|Resources|Ressources|الموارد
menu|Menu|Menu|قائمة الطعام
result|Result|Résultat|النتيجة
terms|Terms|Conditions|الشروط
answer|Reply|Réponse|الرد
meals|Meals eaten|Repas pris|الوجبات
sleep|Sleep|Sommeil|النوم
`);
defineFields('int',`
capacity|Capacity|Capacité|السعة
copies|Copies|Exemplaires|عدد النسخ
quantity|Quantity|Quantité|الكمية
sessions|Number of sessions|Nombre de séances|عدد الحصص
order|Order|Ordre|الترتيب
minimum|Minimum stock|Stock minimum|الحد الأدنى للمخزون
rating|Rating (1–5)|Note (1–5)|التقييم (1–5)
places|Places|Places|الأماكن
odometer|Odometer (km)|Kilométrage|عداد الكيلومترات
weekday|Weekday|Jour|اليوم
`);
defineFields('num',`
coefficient|Coefficient|Coefficient|المعامل
hours|Hours|Heures|الساعات
weight|Weight|Poids|الوزن
maximum|Maximum mark|Note maximale|العلامة القصوى
scale|Marked out of|Barème|سلم التنقيط
passMark|Pass mark|Seuil de réussite|معدل النجاح
percent|Percentage|Pourcentage|النسبة المئوية
score|Score|Score|النتيجة
`);
defineFields('money',`
amount|Amount|Montant|المبلغ
price|Price|Prix|السعر
salary|Monthly base salary|Salaire de base mensuel|الراتب الأساسي الشهري
hourlyRate|Hourly rate|Taux horaire|أجر الساعة
allowance|Fixed allowances|Primes fixes|المنح الثابتة
budget|Budget|Budget|الميزانية
`);
defineFields('date',`
birthDate|Date of birth|Date de naissance|تاريخ الميلاد
date|Date|Date|التاريخ
start|Start date|Date de début|تاريخ البداية
end|End date|Date de fin|تاريخ النهاية
due|Due date|Échéance|تاريخ الاستحقاق
expires|Expiry date|Date d’expiration|تاريخ الانتهاء
returned|Return date|Date de retour|تاريخ الإرجاع
hired|Hire date|Date d’embauche|تاريخ التوظيف
followUp|Next follow-up|Prochaine relance|المتابعة القادمة
`);
defineFields('time',`
from|From|De|من
to|To|À|إلى
timeIn|Time in|Heure d’entrée|وقت الدخول
timeOut|Time out|Heure de sortie|وقت الخروج
`);
defineFields('month','month|Month|Mois|الشهر');
defineFields('email','email|Email|E-mail|البريد الإلكتروني');
defineFields('phone',`
phone|Phone|Téléphone|الهاتف
phone2|Second phone|Deuxième téléphone|هاتف ثان
`);
defineFields('url','link|Link|Lien|الرابط');
defineFields('bool',`
current|Current|En cours|الحالي
mandatory|Mandatory|Obligatoire|إلزامي
canPickUp|May collect the child|Autorisé à récupérer l’enfant|مخول باستلام الطفل
paysFees|Pays the fees|Responsable financier|المسؤول المالي
accepted|Accepted|Accepté|مقبول
signed|Signed|Signé|موقّع
published|Published|Publié|منشور
consentPhoto|Photo consent|Accord photo|الموافقة على التصوير
consentData|Personal-data consent|Accord données personnelles|الموافقة على معالجة البيانات
`);

const options={
 gender:['female|Female|Fille / Femme|أنثى','male|Male|Garçon / Homme|ذكر'],
 studentType:['child|Child|Enfant|طفل','adult|Adult|Adulte|بالغ'],
 regime:['day|Day pupil|Externe|خارجي','half|Half board|Demi-pensionnaire|نصف داخلي','boarder|Boarder|Interne|داخلي'],
 active:['active|Active|Actif|نشط','paused|Paused|Suspendu|موقوف','completed|Completed|Terminé|مكتمل','withdrawn|Withdrawn|Retiré|منسحب'],
 stage:['new|New|Nouveau|جديد','contacted|Contacted|Contacté|تم الاتصال','visit|Visit booked|Visite prévue|زيارة مبرمجة','applied|Applied|Candidat|مترشح','won|Enrolled|Inscrit|مسجل','lost|Lost|Perdu|غير مهتم'],
 decision:['pending|Pending|En attente|قيد الانتظار','accepted|Accepted|Accepté|مقبول','waiting|Waiting list|Liste d’attente|قائمة الانتظار','rejected|Rejected|Refusé|مرفوض'],
 workflow:['open|Open|Ouvert|مفتوح','progress|In progress|En cours|قيد التنفيذ','done|Done|Terminé|منجز','cancelled|Cancelled|Annulé|ملغى'],
 stageLevel:['nursery|Nursery|Crèche|حضانة','preschool|Preschool|Préscolaire|تحضيري','primary|Primary|Primaire|ابتدائي','middle|Middle|Moyen / Collège|متوسط / إعدادي','secondary|Secondary|Secondaire / Lycée|ثانوي','higher|Higher|Supérieur|عالي','training|Training / adults|Formation / adultes|تكوين / كبار'],
 severity:['low|Low|Faible|منخفض','medium|Medium|Moyen|متوسط','high|High|Élevé|مرتفع'],
 delivery:['onsite|In person|Présentiel|حضوري','online|Online|En ligne|عن بعد','hybrid|Hybrid|Hybride|مدمج'],
 assessmentType:['continuous|Continuous assessment|Évaluation continue|تقويم مستمر','test|Test|Devoir|فرض','exam|Exam|Examen / Composition|اختبار','oral|Oral|Oral|شفهي','project|Project|Projet|مشروع','practical|Practical|Pratique|تطبيقي'],
 contractType:['permanent|Permanent|CDI|دائم','fixed|Fixed term|CDD|محدد المدة','hourly|Hourly / part-time|Vacataire|بالساعة'],
 leaveType:['annual|Annual|Annuel|سنوية','sick|Sick|Maladie|مرضية','maternity|Maternity|Maternité|أمومة','unpaid|Unpaid|Sans solde|بدون أجر','other|Other|Autre|أخرى'],
 approval:['pending|Pending|En attente|قيد الانتظار','approved|Approved|Approuvé|موافق عليه','rejected|Rejected|Refusé|مرفوض'],
 staffPresence:['present|Present|Présent|حاضر','late|Late|En retard|متأخر','absent|Absent|Absent|غائب','leave|On leave|En congé|في عطلة'],
 method:['cash|Cash|Espèces|نقدا','cheque|Cheque|Chèque|شيك','transfer|Bank transfer|Virement|تحويل بنكي','card|Card terminal|Carte (TPE)|بطاقة','mobile|Mobile wallet|Portefeuille mobile|محفظة إلكترونية','postal|Postal account|Compte postal|حساب بريدي'],
 chequeState:['held|Held|En portefeuille|محفوظ','deposited|Deposited|Déposé|مودع','cleared|Cleared|Encaissé|محصل','bounced|Returned unpaid|Impayé|مرتجع'],
 movement:['in|In|Entrée|دخول','out|Out|Sortie|خروج'],
 condition:['new|New|Neuf|جديد','good|Good|Bon|جيد','worn|Worn|Usé|مستعمل','broken|Broken|En panne|معطل','retired|Retired|Réformé|خارج الخدمة'],
 audience:['everyone|Everyone|Tout le monde|الجميع','families|Families and students|Familles et élèves|الأولياء والتلاميذ','staff|Staff|Personnel|الموظفون'],
 channel:['whatsapp|WhatsApp|WhatsApp|واتساب','sms|SMS|SMS|رسالة نصية','email|Email|E-mail|بريد إلكتروني','call|Phone call|Appel|مكالمة','letter|Printed letter|Courrier|رسالة ورقية'],
 messageState:['queued|To send|À envoyer|للإرسال','sent|Sent|Envoyé|أرسل','failed|Failed|Échec|فشل'],
 direction:['incoming|Incoming|Arrivée|وارد','outgoing|Outgoing|Départ|صادر'],
 discountType:['percent|Percentage|Pourcentage|نسبة','amount|Fixed amount|Montant fixe|مبلغ ثابت'],
 frequency:['once|One-off|Unique|مرة واحدة','monthly|Monthly|Mensuel|شهري','term|Every term|Trimestriel / Semestriel|كل فصل','session|Per session|Par séance|حسب الحصة'],
 hifz:['new|New memorisation|Nouvelle mémorisation|حفظ جديد','revision|Revision|Révision|مراجعة','tajwid|Tajwid|Tajwid|تجويد'],
 competency:['notyet|Not yet acquired|Non acquis|غير مكتسبة','partial|Partly acquired|En cours d’acquisition|في طور الاكتساب','acquired|Acquired|Acquis|مكتسبة','mastered|Mastered|Maîtrisé|متحكم فيها'],
 documentType:['birth|Birth certificate|Acte de naissance|شهادة ميلاد','photo|Photo|Photo|صورة','transfer|Transfer certificate|Certificat de radiation|شهادة انتقال','medical|Medical certificate|Certificat médical|شهادة طبية','id|Identity document|Pièce d’identité|وثيقة هوية','results|Previous results|Résultats antérieurs|نتائج سابقة','other|Other|Autre|أخرى'],
};
for(const key of Object.keys(options))options[key]=options[key].map(x=>{const [value,...labels]=x.split('|');return {value,labels};});
const select=(key,set,labels)=>fields[key]={key,type:'sel:'+set,labels:L(labels)};
for(const [k,s,l] of [
 ['gender','gender','Sex|Sexe|الجنس'],['type','studentType','Child or adult|Enfant ou adulte|طفل أو بالغ'],['regime','regime','Regime|Régime|النظام'],['status','active','Status|Statut|الحالة'],
 ['stage','stage','Stage|Étape|المرحلة'],['decision','decision','Decision|Décision|القرار'],['progress','workflow','Progress|Avancement|التقدم'],['cycle','stageLevel','Cycle|Cycle|الطور'],
 ['severity','severity','Severity|Gravité|الخطورة'],['delivery','delivery','Delivery|Mode|نمط الدراسة'],['assessmentType','assessmentType','Assessment type|Type d’évaluation|نوع التقويم'],
 ['contractType','contractType','Contract type|Type de contrat|نوع العقد'],['leaveType','leaveType','Leave type|Type de congé|نوع العطلة'],['approval','approval','Approval|Approbation|الموافقة'],
 ['presence','staffPresence','Attendance|Présence|الحضور'],['method','method','Payment method|Mode de paiement|طريقة الدفع'],['chequeState','chequeState','Cheque status|État du chèque|حالة الشيك'],
 ['movement','movement','Movement|Mouvement|الحركة'],['condition','condition','Condition|État|الحالة المادية'],['audience','audience','Audience|Destinataires|الجمهور'],['channel','channel','Channel|Canal|القناة'],
 ['messageState','messageState','Sending status|État d’envoi|حالة الإرسال'],['direction','direction','Direction|Sens|الاتجاه'],['discountType','discountType','Discount type|Type de remise|نوع التخفيض'],
 ['frequency','frequency','Frequency|Périodicité|الدورية'],['hifzType','hifz','Activity|Activité|النشاط'],['mastery','competency','Mastery|Maîtrise|التحكم'],['documentType','documentType','Document type|Type de document|نوع الوثيقة'],
])select(k,s,l);
const reference=(key,entity,labels)=>fields[key]={key,type:'ref:'+entity,labels:L(labels)};
for(const [k,e,l] of [
 ['student','student','Student|Élève|التلميذ'],['guardian','guardian','Guardian|Parent / tuteur|الولي'],['campus','campus','Campus|Site|الفرع'],['year','year','School year|Année scolaire|السنة الدراسية'],
 ['term','term','Term|Trimestre / semestre|الفصل'],['level','level','Level|Niveau|المستوى'],['class','class','Class / group|Classe / groupe|القسم / الفوج'],['subject','subject','Subject|Matière|المادة'],
 ['room','room','Room|Salle|القاعة'],['employee','employee','Staff member|Membre du personnel|الموظف'],['programme','programme','Programme|Formation|البرنامج'],['lead','lead','Enquiry|Prospect|طلب معلومات'],
 ['feePlan','feePlan','Fee plan|Grille tarifaire|خطة الرسوم'],['supplier','supplier','Supplier|Fournisseur|المورد'],['book','book','Book|Livre|الكتاب'],['item','stockItem','Item|Article|المادة المخزنة'],
 ['asset','asset','Asset|Équipement|التجهيز'],['vehicle','vehicle','Vehicle|Véhicule|المركبة'],['route','route','Route|Itinéraire|الخط'],['stop','stop','Stop|Arrêt|المحطة'],['dorm','dorm','Boarding room|Chambre d’internat|غرفة الإقامة'],
 ['club','club','Club|Club|النادي'],['trip','event','Event|Événement|النشاط'],['client','client','Company client|Entreprise cliente|المؤسسة الزبونة'],['exam','examSession','Exam session|Session d’examen|دورة الامتحان'],['competence','competence','Competency|Compétence|الكفاءة'],['product','product','Product|Produit|المنتج'],
])reference(k,e,l);

// depth: engine = has calculations and rules; records = registers, forms, search, history, files, import and export; connector = needs an outside provider.
const groups=[],features=[],entities={};
const group=(key,labels)=>groups.push({key,labels:L(labels)});
function feature(key,labels,opts,...list){
 const f={key,labels:L(labels),group:groups.at(-1).key,on:true,depth:'records',needs:[],entities:[],...opts};features.push(f);
 for(const line of list){const [id,names,spec,extra]=line;const parsed=spec.split(' ').map(x=>({key:x.replace('!',''),required:x.endsWith('!')}));
  for(const p of parsed)if(!fields[p.key])throw Error('Unknown field '+p.key+' in '+id);
  entities[id]={key:id,feature:key,labels:L(names),fields:parsed,...extra};f.entities.push(id);}
}
group('admissions','Admissions|Admissions|القبول والتسجيل');
feature('leads','Enquiries and follow-up|Prospects et relances|طلبات المعلومات والمتابعة',{},
 ['lead','Enquiries|Prospects|طلبات المعلومات','name! phone! email source type level programme stage followUp employee notes']);
feature('applications','Applications and waiting list|Dossiers et liste d’attente|ملفات الترشح وقائمة الانتظار',{},
 ['application','Applications|Candidatures|ملفات الترشح','name! birthDate gender type phone! lead level programme campus date previousSchool decision notes']);
feature('placement','Placement tests|Tests de niveau|اختبارات تحديد المستوى',{},
 ['placementTest','Placement tests|Tests de niveau|اختبارات المستوى','name! date! phone subject score maximum level employee notes']);
feature('contracts','Family and learner contracts|Contrats d’inscription|عقود التسجيل',{needs:['students']},
 ['schoolContract','Contracts|Contrats|العقود','student! guardian year reference date! start end amount signed terms']);
feature('reenrolment','Re-enrolment campaigns|Réinscriptions|إعادة التسجيل',{needs:['students']},
 ['reenrolment','Re-enrolment|Réinscriptions|إعادة التسجيل','student! year! level decision date notes']);

group('students','Students|Élèves|التلاميذ');
feature('students','Student files|Dossiers élèves|ملفات التلاميذ',{locked:true},
 ['student','Students|Élèves|التلاميذ','name! nameAr code nationalId type birthDate birthPlace gender nationality campus phone email address city regime previousSchool status consentPhoto consentData notes']);
feature('guardians','Parents and guardians|Parents et tuteurs|الأولياء',{needs:['students']},
 ['guardian','Guardians|Parents / tuteurs|الأولياء','name! nameAr phone! phone2 email nationalId occupation address language notes'],
 ['family','Family links|Liens familiaux|الروابط العائلية','student! guardian! relation! canPickUp paysFees notes']);
feature('documents','Student documents|Pièces du dossier|وثائق الملف',{needs:['students']},
 ['studentDocument','Documents|Pièces|الوثائق','student! documentType! reference date expires notes']);
feature('health','Health and infirmary|Santé et infirmerie|الصحة والعيادة',{needs:['students'],sensitive:true},
 ['healthFile','Health files|Fiches santé|الملفات الصحية','student! bloodGroup allergies conditions medication doctor phone notes'],
 ['infirmaryVisit','Infirmary visits|Passages à l’infirmerie|زيارات العيادة','student! date! timeIn description! medication action employee']);
feature('discipline','Discipline and behaviour|Discipline et conduite|الانضباط والسلوك',{needs:['students']},
 ['incident','Behaviour reports|Rapports de conduite|تقارير السلوك','student! date! severity description! action employee']);
feature('awards','Awards and achievements|Récompenses|التكريمات والإنجازات',{needs:['students']},
 ['award','Awards|Récompenses|التكريمات','student! date! title! description']);
feature('support','Counselling and special needs|Suivi psychopédagogique|الإرشاد والاحتياجات الخاصة',{needs:['students'],sensitive:true},
 ['supportPlan','Support plans|Plans de suivi|خطط الدعم','student! start! end employee objectives! action result']);
feature('alumni','Alumni|Anciens élèves|الخريجون',{on:false},
 ['alumnus','Alumni|Anciens élèves|الخريجون','name! phone email end occupation company city notes']);

group('academics','Teaching|Pédagogie|البيداغوجيا');
feature('structure','Years, classes, subjects and rooms|Années, classes, matières et salles|السنوات والأقسام والمواد والقاعات',{locked:true},
 ['campus','Campuses|Sites|الفروع','name! code address city phone'],
 ['year','School years|Années scolaires|السنوات الدراسية','name! start! end! current'],
 ['term','Terms|Trimestres / semestres|الفصول','year! name! order! start! end!'],
 ['level','Levels|Niveaux|المستويات','name! nameAr cycle order'],
 ['subject','Subjects|Matières|المواد','name! nameAr code category'],
 ['room','Rooms|Salles|القاعات','name! campus capacity category'],
 ['class','Classes and groups|Classes et groupes|الأقسام والأفواج','name! nameAr year! campus level programme employee capacity delivery scale passMark status'],
 ['enrolment','Class lists|Listes des classes|قوائم الأقسام','student! class! start end status'],
 ['teaching','Teaching assignments|Affectations|إسناد المواد','class! subject! employee coefficient! hours']);
feature('timetable','Timetable with clash checks|Emploi du temps avec contrôle des conflits|جدول التوقيت مع كشف التعارض',{depth:'engine'},
 ['slot','Timetable|Emploi du temps|جدول التوقيت','class! subject! weekday! from! to! employee room link']);
feature('rollcall','Daily attendance|Appel quotidien|الحضور اليومي',{depth:'engine'});
feature('justifications','Absence justifications|Justificatifs d’absence|تبرير الغيابات',{needs:['rollcall']},
 ['justification','Justifications|Justificatifs|التبريرات','student! start! end! description! approval']);
feature('marks','Marks and averages|Notes et moyennes|العلامات والمعدلات',{depth:'engine'});
feature('reportcards','Report cards|Bulletins|كشوف النقاط',{depth:'engine',needs:['marks']});
feature('competencies','Competency tracking|Suivi des compétences|متابعة الكفاءات',{},
 ['competence','Competencies|Compétences|الكفاءات','title! subject level description'],
 ['competenceResult','Competency results|Résultats par compétence|نتائج الكفاءات','student! competence! term mastery! date employee notes']);
feature('exams','Exam sessions and seating|Sessions d’examen et places|دورات الامتحانات وأماكن الجلوس',{},
 ['examSession','Exam sessions|Sessions d’examen|دورات الامتحان','name! class subject date! from! to! room employee notes'],
 ['examSeat','Exam seating|Places d’examen|أماكن الجلوس','exam! student! room seat! notes']);
feature('homework','Homework|Devoirs à la maison|الواجبات المنزلية',{},
 ['homework','Homework|Devoirs|الواجبات','class! subject title! description date due! link published']);
feature('lessonlog','Lesson log and planning|Cahier de textes et progression|دفتر النصوص والتدرجات',{},
 ['lessonLog','Lesson log|Cahier de textes|دفتر النصوص','class! subject! date! title! description employee'],
 ['lessonPlan','Lesson plans|Fiches pédagogiques|المذكرات البيداغوجية','title! subject level employee objectives resources approval']);
feature('substitutions','Substitutions|Remplacements|الاستخلاف',{},
 ['substitution','Substitutions|Remplacements|الاستخلاف','date! class! subject from to employee! approval notes']);
feature('councils','Class councils|Conseils de classe|مجالس الأقسام',{},
 ['council','Class councils|Conseils de classe|مجالس الأقسام','class! term date! description action']);
feature('onlineclass','Online classes|Classes en ligne|الدروس عن بعد',{},
 ['onlineClass','Online classes|Classes en ligne|الدروس عن بعد','class! subject title! date! from! to! link! employee']);
feature('learning','Courses, quizzes and assignments|Cours, quiz et travaux|الدروس والاختبارات والأعمال',{depth:'engine'});
feature('quran','Quran memorisation|Mémorisation du Coran|تحفيظ القرآن',{on:false},
 ['hifz','Memorisation log|Suivi de mémorisation|سجل الحفظ','student! date! hifzType! surah! verses rating employee notes']);
feature('nursery','Nursery daily report|Cahier de vie crèche|التقرير اليومي للحضانة',{on:false},
 ['nurseryDay','Daily reports|Rapports quotidiens|التقارير اليومية','student! date! timeIn timeOut meals sleep description employee']);

group('training','Adult training|Formation des adultes|تكوين الكبار');
feature('programmes','Programmes and prices|Formations et tarifs|البرامج والأسعار',{},
 ['programme','Programmes|Formations|البرامج','name! nameAr code category hours sessions price delivery description']);
feature('packs','Prepaid session packs|Forfaits de séances|باقات الحصص المدفوعة مسبقا',{depth:'engine',needs:['rollcall']},
 ['pack','Session packs|Forfaits|الباقات','student! class! start! end sessions! price']);
feature('corporate','Company clients|Entreprises clientes|المؤسسات الزبونة',{},
 ['client','Company clients|Entreprises|المؤسسات','name! taxId contact phone email address notes'],
 ['training','Training agreements|Conventions de formation|اتفاقيات التكوين','client! programme class reference date! places amount signed notes']);
feature('certificates','Certificates and attestations|Certificats et attestations|الشهادات والإفادات',{depth:'engine'},
 ['certificate','Issued certificates|Documents délivrés|الشهادات الصادرة','student! title! body date!',{numbered:'CRT'}],
 ['template','Document templates|Modèles de documents|نماذج الوثائق','title! language body!']);
feature('internships','Internships|Stages|التربصات',{on:false},
 ['internship','Internships|Stages|التربصات','student! company! contact phone start! end employee result']);

group('finance','Finance|Finances|المالية');
feature('fees','Fees, invoices and instalments|Frais, factures et échéances|الرسوم والفواتير والأقساط',{depth:'engine'},
 ['feePlan','Fee plans|Grilles tarifaires|خطط الرسوم','name! year level programme amount! frequency sessions description'],
 ['discount','Discounts and scholarships|Remises et bourses|التخفيضات والمنح','student! title! discountType! percent amount start end approval notes']);
feature('payments','Payments and receipts|Paiements et reçus|المدفوعات والوصولات',{depth:'engine',needs:['fees']});
feature('cheques','Cheque follow-up|Suivi des chèques|متابعة الشيكات',{},
 ['cheque','Cheques|Chèques|الشيكات','reference! bank! person amount! due! chequeState student notes']);
feature('expenses','Expenses and suppliers|Dépenses et fournisseurs|المصاريف والموردون',{},
 ['supplier','Suppliers|Fournisseurs|الموردون','name! taxId contact phone email address category'],
 ['expense','Expenses|Dépenses|المصاريف','date! title! category! amount! method supplier campus reference approval notes']);
feature('purchasing','Purchase orders|Bons de commande|طلبات الشراء',{on:false},
 ['purchase','Purchase orders|Bons de commande|طلبات الشراء','supplier! date! description! amount! approval progress notes',{numbered:'PO'}]);
feature('budgets','Budgets|Budgets|الميزانيات',{on:false},
 ['budgetLine','Budget lines|Lignes budgétaires|بنود الميزانية','year! category! budget! campus notes']);
feature('cashdesk','Cash desk closing|Clôture de caisse|إغلاق الصندوق',{depth:'engine',needs:['payments']},
 ['cashClose','Cash closings|Clôtures|عمليات الإغلاق','date! employee amount! notes']);
feature('donations','Donations and grants|Dons et subventions|التبرعات والإعانات',{on:false},
 ['donation','Donations|Dons|التبرعات','date! person! amount! method reference notes']);
feature('onlinepay','Online payment|Paiement en ligne|الدفع الإلكتروني',{on:false,depth:'connector',needs:['payments']});
feature('einvoice','Government e-invoicing|Facturation électronique officielle|الفوترة الإلكترونية الرسمية',{on:false,depth:'connector',needs:['fees']});

group('hr','Staff|Personnel|الموظفون');
feature('staff','Staff files|Dossiers du personnel|ملفات الموظفين',{locked:true},
 ['employee','Staff|Personnel|الموظفون','name! nameAr code position! phone email birthDate nationality qualification hired campus status notes']);
feature('employment','Employment contracts|Contrats de travail|عقود العمل',{sensitive:true},
 ['employment','Employment contracts|Contrats de travail|عقود العمل','employee! contractType! start! end salary hourlyRate allowance socialId bank account']);
feature('staffattendance','Staff attendance and hours|Pointage et heures du personnel|حضور وساعات الموظفين',{},
 ['staffDay','Staff attendance|Pointage|حضور الموظفين','employee! date! presence! timeIn timeOut hours notes']);
feature('leave','Leave requests|Congés|العطل',{},
 ['leave','Leave|Congés|العطل','employee! leaveType! start! end! approval notes']);
feature('payroll','Payroll and payslips|Paie et bulletins de paie|الأجور وكشوف الراتب',{depth:'engine',needs:['employment','staffattendance'],sensitive:true},
 ['advance','Salary advances|Avances sur salaire|التسبيقات','employee! date! amount! month! approval notes']);
feature('recruitment','Recruitment|Recrutement|التوظيف',{on:false},
 ['candidate','Candidates|Candidats|المترشحون','name! position! phone email qualification date decision notes']);
feature('evaluations','Staff reviews and training|Évaluations et formation du personnel|تقييم وتكوين الموظفين',{on:false},
 ['evaluation','Staff reviews|Évaluations|التقييمات','employee! date! rating objectives result'],
 ['staffTraining','Staff training|Formations du personnel|تكوين الموظفين','employee! title! start end hours result']);

group('life','School life|Vie scolaire|الحياة المدرسية');
feature('transport','Transport|Transport scolaire|النقل المدرسي',{on:false},
 ['vehicle','Vehicles|Véhicules|المركبات','plate! make capacity employee expires odometer condition notes'],
 ['route','Routes|Itinéraires|الخطوط','name! vehicle employee from to price notes'],
 ['stop','Stops|Arrêts|المحطات','route! name! order timeIn timeOut address'],
 ['rider','Riders|Élèves transportés|المستفيدون من النقل','student! route! stop start end status']);
feature('canteen','Canteen|Cantine|المطعم المدرسي',{on:false},
 ['mealPlan','Meal subscriptions|Abonnements cantine|اشتراكات المطعم','student! start! end price allergies status'],
 ['menuDay','Menus|Menus|قوائم الطعام','date! menu! allergies published']);
feature('boarding','Boarding|Internat|الإقامة الداخلية',{on:false},
 ['dorm','Boarding rooms|Chambres|غرف الإقامة','name! campus capacity! gender employee'],
 ['boarder','Boarders|Internes|المقيمون','student! dorm! start! end status notes']);
feature('library','Library|Bibliothèque|المكتبة',{depth:'engine',on:false},
 ['book','Books|Livres|الكتب','title! author isbn publisher category language copies! location'],
 ['loan','Loans|Prêts|الإعارات','book! student employee date! due! returned notes']);
feature('clubs','Clubs and activities|Clubs et activités|النوادي والأنشطة',{},
 ['club','Clubs|Clubs|النوادي','name! employee room weekday from to capacity price'],
 ['clubMember','Club members|Membres des clubs|أعضاء النوادي','club! student! start status']);
feature('events','Events and trips|Événements et sorties|الفعاليات والرحلات',{},
 ['event','Events and trips|Événements et sorties|الفعاليات والرحلات','title! date! end location price capacity audience description published'],
 ['participant','Participants|Participants|المشاركون','trip! student! accepted notes']);
feature('shop','Uniforms, books and shop|Uniformes, livres et boutique|الزي والكتب والمتجر',{on:false},
 ['product','Products|Produits|المنتجات','name! category size price! quantity'],
 ['sale','Sales|Ventes|المبيعات','date! product! student person quantity! amount! method']);

group('operations','Operations|Moyens généraux|الوسائل العامة');
feature('stock','Stock|Stock|المخزون',{depth:'engine'},
 ['stockItem','Stock items|Articles|المواد','name! code category unit minimum location'],
 ['stockMove','Stock movements|Mouvements de stock|حركات المخزون','item! date! movement! quantity! person reference notes']);
feature('assets','Equipment and maintenance|Équipements et maintenance|التجهيزات والصيانة',{},
 ['asset','Equipment|Équipements|التجهيزات','name! serial category campus room date price condition'],
 ['repair','Maintenance requests|Demandes de maintenance|طلبات الصيانة','title! asset room date! severity progress employee price description']);
feature('bookings','Room bookings|Réservation de salles|حجز القاعات',{depth:'engine'},
 ['booking','Room bookings|Réservations|الحجوزات','room! date! from! to! person! title approval']);
feature('visitors','Visitors and gate|Visiteurs et accueil|الزوار والبوابة',{},
 ['visitor','Visitors|Visiteurs|الزوار','person! date! timeIn! timeOut nationalId phone title employee']);
feature('pickup','Child collection log|Registre de sortie des enfants|سجل استلام الأطفال',{},
 ['pickupLog','Collection log|Registre de sortie|سجل الاستلام','student! date! timeOut! guardian person nationalId employee notes']);
feature('mail','Official mail register|Registre du courrier|سجل البريد الإداري',{},
 ['letter','Mail register|Registre du courrier|سجل البريد','direction! date! reference sender recipient title! due progress']);
feature('tasks','Tasks and meetings|Tâches et réunions|المهام والاجتماعات',{},
 ['task','Tasks|Tâches|المهام','title! employee due severity progress description'],
 ['meeting','Meetings|Réunions|الاجتماعات','title! date! from room description action']);
feature('safety','Safety, insurance and licences|Sécurité, assurances et agréments|السلامة والتأمين والتراخيص',{},
 ['compliance','Licences and insurance|Agréments et assurances|التراخيص والتأمينات','title! category company policy start expires! notes'],
 ['accident','Accidents and drills|Accidents et exercices|الحوادث والتمارين','date! title! severity student description! action']);

group('communication','Communication|Communication|التواصل');
feature('announcements','Announcements|Annonces|الإعلانات',{},
 ['announcement','Announcements|Annonces|الإعلانات','title! body! audience! class date! end published']);
feature('messages','Messages to families|Messages aux familles|رسائل الأولياء',{depth:'engine'},
 ['message','Messages|Messages|الرسائل','person! phone channel! body! student messageState date']);
feature('smsgateway','Automatic SMS and WhatsApp sending|Envoi automatique SMS et WhatsApp|الإرسال الآلي للرسائل',{on:false,depth:'connector',needs:['messages']});
feature('appointments','Parent appointments|Rendez-vous parents|مواعيد الأولياء',{},
 ['appointment','Appointments|Rendez-vous|المواعيد','person! student employee date! from! to phone title approval notes']);
feature('complaints','Requests and complaints|Demandes et réclamations|الطلبات والشكاوى',{},
 ['complaint','Requests and complaints|Demandes et réclamations|الطلبات والشكاوى','person! student date! title! description! progress answer']);
feature('surveys','Satisfaction follow-up|Enquêtes de satisfaction|استطلاعات الرضا',{on:false},
 ['surveyResult','Survey answers|Réponses|الإجابات','date! title! person rating answer']);

group('system','Administration|Administration|الإدارة');
feature('custom','Custom fields and custom modules|Champs et modules personnalisés|الحقول والوحدات المخصصة',{depth:'engine'});
feature('exchange','Import and export|Import et export|الاستيراد والتصدير',{depth:'engine'});
feature('reports','Management dashboard|Tableau de bord de direction|لوحة قيادة الإدارة',{depth:'engine'});
feature('portal','Family and student portal|Espace famille et élève|فضاء الأولياء والتلاميذ',{depth:'engine'});
feature('ministry','Ministry platform links|Liaison plateformes ministérielles|الربط مع منصات الوزارة',{on:false,depth:'connector'});
feature('biometric','Badge and biometric readers|Badges et lecteurs biométriques|قارئات البطاقات والبصمة',{on:false,depth:'connector'});

// Starting points only. Every value can be changed in Settings; tax and payroll rates are deliberately left for the school to enter.
const countries={
 DZ:{labels:L('Algeria|Algérie|الجزائر'),currency:'DZD',digits:2,scale:20,terms:3,weekend:[5,6],zone:'Africa/Algiers',dial:'213'},
 MA:{labels:L('Morocco|Maroc|المغرب'),currency:'MAD',digits:2,scale:20,terms:2,weekend:[0],zone:'Africa/Casablanca',dial:'212'},
 TN:{labels:L('Tunisia|Tunisie|تونس'),currency:'TND',digits:3,scale:20,terms:3,weekend:[0],zone:'Africa/Tunis',dial:'216'},
 LY:{labels:L('Libya|Libye|ليبيا'),currency:'LYD',digits:3,scale:100,terms:2,weekend:[5,6],zone:'Africa/Tripoli',dial:'218'},
 EG:{labels:L('Egypt|Égypte|مصر'),currency:'EGP',digits:2,scale:100,terms:2,weekend:[5,6],zone:'Africa/Cairo',dial:'20'},
 MR:{labels:L('Mauritania|Mauritanie|موريتانيا'),currency:'MRU',digits:2,scale:20,terms:3,weekend:[6,0],zone:'Africa/Nouakchott',dial:'222'},
};

// Access levels: 0 none, 1 view, 2 add and edit, 3 full (archive, cancel, approve).
const presets={
 secretary:{labels:L('Secretary / registrar|Secrétaire / scolarité|الأمانة / التمدرس'),levels:{leads:3,applications:3,placement:3,contracts:3,reenrolment:3,students:3,guardians:3,documents:3,awards:2,structure:2,timetable:2,rollcall:2,justifications:3,exams:2,certificates:3,programmes:1,staff:1,fees:1,announcements:2,messages:2,appointments:3,complaints:3,visitors:3,pickup:3,mail:3,tasks:2,events:2,clubs:2,exchange:2}},
 accountant:{labels:L('Accountant|Comptable|المحاسب'),levels:{students:1,guardians:1,structure:1,programmes:1,corporate:3,contracts:1,fees:3,payments:3,cheques:3,expenses:3,purchasing:3,budgets:3,cashdesk:3,donations:3,staff:1,employment:3,staffattendance:2,payroll:3,shop:2,stock:1,messages:2,reports:1,exchange:2}},
 cashier:{labels:L('Cashier|Caissier|أمين الصندوق'),levels:{students:1,guardians:1,structure:1,fees:1,payments:2,cheques:2,cashdesk:2,shop:2}},
 hr:{labels:L('HR manager|Responsable RH|مسؤول الموارد البشرية'),levels:{staff:3,employment:3,staffattendance:3,leave:3,payroll:3,recruitment:3,evaluations:3,tasks:2,exchange:2}},
 supervisor:{labels:L('Supervisor / pedagogical lead|Surveillant / responsable pédagogique|المشرف / المسؤول البيداغوجي'),levels:{students:2,guardians:1,structure:3,timetable:3,rollcall:3,justifications:3,marks:3,reportcards:3,competencies:3,exams:3,homework:3,lessonlog:3,substitutions:3,councils:3,onlineclass:3,discipline:3,awards:3,staff:1,announcements:3,messages:2,appointments:2,quran:3,nursery:3,clubs:2,events:3,pickup:2}},
 nurse:{labels:L('Nurse|Infirmier|الممرض'),levels:{students:1,guardians:1,structure:1,health:3,safety:2,messages:2}},
 librarian:{labels:L('Librarian|Bibliothécaire|أمين المكتبة'),levels:{students:1,structure:1,staff:1,library:3}},
 operations:{labels:L('Operations manager|Responsable moyens généraux|مسؤول الوسائل العامة'),levels:{students:1,structure:1,staff:1,transport:3,canteen:3,boarding:3,stock:3,assets:3,bookings:3,visitors:3,pickup:2,safety:3,purchasing:2,shop:3,tasks:3}},
 reception:{labels:L('Reception|Accueil|الاستقبال'),levels:{leads:2,students:1,guardians:1,structure:1,visitors:2,pickup:2,appointments:2,complaints:2,messages:2,bookings:2,mail:2}},
};
const teacherLevels={students:1,structure:1,timetable:1,rollcall:2,marks:2,competencies:2,homework:2,lessonlog:2,onlineclass:2,discipline:2,awards:2,exams:1,quran:2,nursery:2,announcements:1,substitutions:1,councils:1,learning:2,bookings:2};

module.exports={fields,options,groups,features,entities,countries,presets,teacherLevels,byKey:Object.fromEntries(features.map(f=>[f.key,f]))};
