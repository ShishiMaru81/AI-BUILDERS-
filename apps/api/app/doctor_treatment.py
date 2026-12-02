"""Source-backed treatment navigation for photo screening and Farmer Chat."""

import re
import unicodedata


DAE_PUBLICATIONS = 'https://dae.gov.bd/sites/default/files/files/dae.portal.gov.bd/page/8a812db0_3544_4105_b066_df78074d3efb/'
DAE_REGISTER = DAE_PUBLICATIONS + 'Registered%20Agricultural%20PesticidesList%20%286%29.pdf'
DAE_DIRECTORY = 'https://prism.dae.gov.bd/pesticide-list'
EARLY_GUIDE = 'https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/early-blight-in-tomato-and-potato'
LATE_GUIDE = 'https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/late-blight'
VIRUS_GUIDE = 'https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/tomato-viruses'
POTATO_LEAF_ROLL = 'https://www.bamis.gov.bd/en/diseases/1/all/52/'
BARI_POTATO_LATE = 'https://file.portal.gov.bd/uploads/041c2f0e-ff60-4628-8bf5-a23d1dab9d4f/652/4d0/dcc/6524d0dcc2851216545692.pdf#page=35'
LEAF_MOLD_GUIDE = 'https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/disease-management/tomato-leaf-mold'
SEPTORIA_GUIDE = 'https://extension.umd.edu/resource/septoria-leaf-spot-tomatoes'
BACTERIAL_SPOT_GUIDE = 'https://plantdiseasehandbook.tamu.edu/food-crops/vegetable-crops/tomato/'
TOMATO_DISORDERS = 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/yard-and-garden-problems/tomato-disorders'
STORAGE_GUIDE = 'https://www.fao.org/4/s8270e/S8270E07.htm'

RIDOMIL = {'name': 'Ridomil Gold MZ 68 WG', 'ingredient': 'Metalaxyl-M + mancozeb', 'registration': 'AP-1075',
           'source_url': DAE_REGISTER + '#page=34'}
ONTHANE = {'name': 'Onthane 80 WP', 'ingredient': 'Mancozeb', 'registration': 'AP-965',
           'source_url': DAE_REGISTER + '#page=26'}
REVUS = {'name': 'Revus 250 SC', 'ingredient': 'Mandipropamid', 'registration': 'AP-2534',
         'source_url': DAE_REGISTER + '#page=36'}
REGISTRY_EXAMPLES = {
    ('tomato', 'early'): (RIDOMIL, ONTHANE),
    ('tomato', 'late'): (RIDOMIL, ONTHANE),
    ('potato', 'early'): (ONTHANE,),
    ('potato', 'late'): (REVUS, ONTHANE),
}

# These checks apply to the exact formulation on the current Bangladesh label.
PRODUCT_CHECKS = (
    ('Confirm the crop and disease with an agricultural extension officer. Match the trade name, formulation and DAE registration number to the current label on the container.',
     'কৃষি কর্মকর্তার সঙ্গে ফসল ও রোগ মিলিয়ে নিন। পাত্রের বর্তমান লেবেলে পণ্যের নাম, ফর্মুলেশন ও ডিএই নিবন্ধন নম্বর মিলিয়ে দেখুন।'),
    ('Read the label for the required protective equipment, when people can re-enter the field and how long to wait before harvesting.',
     'কী সুরক্ষা সরঞ্জাম লাগবে, কখন জমিতে আবার ঢোকা যাবে এবং ফসল তোলার আগে কত দিন অপেক্ষা করতে হবে, তা লেবেলে দেখুন।'),
    ('Treat listed products as separate options. Have an adviser check the exact labels before combining products.',
     'তালিকার পণ্যগুলো আলাদা বিকল্প। একসঙ্গে ব্যবহারের আগে নির্দিষ্ট লেবেল কৃষি কর্মকর্তার সঙ্গে মিলিয়ে নিন।'),
    ('If the officer recommends a spray program, keep the product names and dates. Ask how to rotate products with different modes of action.',
     'কৃষি কর্মকর্তা স্প্রের পরিকল্পনা দিলে পণ্যের নাম ও তারিখ লিখে রাখুন। ভিন্ন কার্যপদ্ধতির পণ্য কীভাবে পালা করে ব্যবহার করবেন, তা জেনে নিন।'),
)

BLIGHTS = {
    'early': ('early blight', 'early blight alternaria', 'early blight alternaria solani', 'alternaria blight', 'আগাম ধসা', 'আগাম ধ্বসা'),
    'late': ('late blight', 'late blight phytophthora infestans', 'নাবি ধসা', 'নাবী ধসা', 'নাবি ধ্বসা', 'নাবী ধ্বসা', 'লেট ব্লাইট'),
}
TOMATO_FOLIAR_PLANS = (
    (
        ('leaf mold', 'leaf mould', 'leaf mold passalora fulva'),
        ('leaf mold', 'পাতার ছাঁচ'),
        LEAF_MOLD_GUIDE,
        (
            ('Turn over older leaves to check for olive-brown growth below yellow patches. Record which rows have the most symptoms.',
             'পুরোনো পাতা উল্টে হলুদ দাগের নিচে জলপাই-বাদামি ছাঁচ আছে কি না দেখুন। কোন সারিতে বেশি লক্ষণ, তা লিখে রাখুন।'),
            ('Ventilate covered beds and water at the base so the foliage dries sooner.',
             'ছাউনির নিচে বাতাস চলাচল বাড়ান এবং গাছের গোড়ায় পানি দিন যাতে পাতা দ্রুত শুকায়।'),
        ),
        (
            ('Leave room between plants for air movement. If you use stakes or trellises, clean them between crops.',
             'বাতাস চলাচলের জন্য গাছের মাঝে ফাঁকা রাখুন। খুঁটি বা মাচা ব্যবহার করলে এক ফসলের পর আরেক ফসলের আগে তা পরিষ্কার করুন।'),
            ('Clear infected residues after harvest. Ask a local adviser about varieties suited to leaf mold pressure under cover.',
             'ফসল তোলার পর আক্রান্ত অবশিষ্টাংশ সরান। ছাউনির নিচে পাতার ছাঁচের চাপ সহ্য করতে পারে এমন জাত সম্পর্কে কৃষি কর্মকর্তার কাছে জেনে নিন।'),
        ),
    ),
    (
        ('septoria leaf spot', 'septoria leaf spot septoria lycopersici', 'septoria'),
        ('Septoria leaf spot', 'সেপ্টোরিয়া পাতার দাগ'),
        SEPTORIA_GUIDE,
        (
            ('Look for small, pale-centered spots on the lower leaves. Check whether fresh spots are moving up the plant.',
             'নিচের পাতায় ফ্যাকাশে কেন্দ্রসহ ছোট দাগ দেখুন। নতুন দাগ গাছের ওপরের দিকে উঠছে কি না খেয়াল করুন।'),
            ('Water the soil, keep leaves away from wet soil and clean tools between affected and healthy rows.',
             'মাটিতে পানি দিন, ভেজা মাটি থেকে পাতা দূরে রাখুন এবং আক্রান্ত সারি থেকে সুস্থ সারিতে যাওয়ার আগে যন্ত্র পরিষ্কার করুন।'),
        ),
        (
            ('Use mulch and leave room between plants to reduce splash and help leaves dry.',
             'ছিটা কমাতে মালচ দিন এবং পাতা শুকাতে গাছের মাঝে ফাঁকা রাখুন।'),
            ('After harvest remove affected residues and plan a rotation away from tomatoes and their close relatives.',
             'ফসল তোলার পর আক্রান্ত অবশিষ্টাংশ সরিয়ে টমেটো ও কাছের গোত্রের বাইরের ফসল দিয়ে পর্যায়ক্রমে চাষের পরিকল্পনা করুন।'),
        ),
    ),
    (
        ('bacterial spot', 'bacterial leaf spot', 'bacterial spot xanthomonas'),
        ('bacterial spot', 'ব্যাকটেরিয়াজনিত পাতার দাগ'),
        BACTERIAL_SPOT_GUIDE,
        (
            ('Mark the plants with fresh spots and photograph leaves and fruit, if present. Ask your extension officer to distinguish bacterial spot from similar diseases.',
             'নতুন দাগ থাকা গাছ চিহ্নিত করুন এবং পাতা ও ফল থাকলে ফলের ছবি তুলুন। একই রকম লক্ষণ থাকা রোগ থেকে ব্যাকটেরিয়াজনিত দাগ আলাদা করতে কৃষি কর্মকর্তার সাহায্য নিন।'),
            ('Avoid handling wet plants and use irrigation at the base to reduce splash between rows.',
             'ভেজা গাছ ধরবেন না এবং সারির মধ্যে পানির ছিটা কমাতে গোড়ায় পানি দিন।'),
        ),
        (
            ('Start with healthy seed or transplants. Remove volunteer plants and affected crop debris after harvest.',
             'সুস্থ বীজ বা চারা দিয়ে শুরু করুন। ফসল তোলার পর নিজে থেকে গজানো গাছ ও আক্রান্ত অবশিষ্টাংশ সরিয়ে ফেলুন।'),
            ('Rotate away from tomato and pepper in affected plots and clean tools before moving between plantings.',
             'আক্রান্ত জমিতে টমেটো ও মরিচের বাইরের ফসল দিন এবং এক জমি থেকে অন্য জমিতে যাওয়ার আগে যন্ত্র পরিষ্কার করুন।'),
        ),
    ),
)
VIRAL = re.compile(r'\b(?:virus|viral|mosaic|potato leafroll|potato leaf roll|yellow leaf curl)\b|ভাইরাস|মোজাইক')
TREATMENT = re.compile(
    r'\b(?:pesticides?|fungicides?|insecticides?|medicin(?:e|es)|treat(?:ment|ments)?|spray(?:ing)?|ridomil|revus|oshudh|oushodh)\b'
    r'|ওষুধ|ঔষধ|প্রতিকার|স্প্রে|ছত্রাকনাশক|বালাইনাশক|কীটনাশক'
)
DOSAGE = re.compile(
    r'\b(?:dos(?:e|age)|dilut\w*|mix(?:ing)?|spray rate|how (?:much|often)|how many (?:ml|litres?|liters?|grams?)|per (?:acre|litre|liter))\b'
    r'|\d\s*(?:mg|ml|grams?|litres?|liters?)\b|মেশা|মাত্রা|ডোজ|প্রতি লিটার|কত মিলি|কত গ্রাম'
)
NON_CROP = re.compile(r'\b(?:fever|headache|my child|my dog|swallowed|poisoning)\b|জ্বর|মাথাব্যথা|বিষক্রিয়া')
HARVESTED = re.compile(r'\b(?:harvested|after harvest|post harvest|rotten (?:potatoes?|tomatoes?)|in storage)\b|তোলা ফসল|পচা আলু|পচা টমেটো')


def _normalize(value):
    return ' '.join(re.sub(r'[_()–—-]', ' ', unicodedata.normalize('NFKC', str(value or '')).casefold()).split())


def _condition_name(condition):
    name = _normalize(condition).strip(' .')
    name = re.sub(r'^(?:possible |suspected |tomato |potato |সম্ভাব্য |টমেটোর |আলুর )+', '', name)
    return name.removesuffix(' রোগ')


def _blight_name(condition):
    name = _condition_name(condition)
    return next((key for key, labels in BLIGHTS.items() if name in map(_normalize, labels)), None)


def _mentions_blight(text, label):
    label = _normalize(label)
    suffix = r'(?:র|য়|তে)?' if re.search(r'[\u0980-\u09ff]', label) else ''
    return re.search(r'(?<![\w\u0980-\u09ff])' + re.escape(label) + suffix + r'(?![\w\u0980-\u09ff])', text)


def _source(label, url):
    return {'label': label, 'url': url}


def _card(status, crop, locale, summary, steps=(), sources=(), products=(), condition=None,
          *, short_term=None, long_term=(), product_checks=()):
    bn = locale == 'bn'
    directory = _source('ডিএই বালাইনাশকের তালিকা' if bn else 'DAE pesticide directory', DAE_DIRECTORY)
    return {
        'status': status, 'crop': crop, 'condition': condition,
        'summary': summary[bn], 'steps': [step[bn] for step in steps],
        'short_term': [step[bn] for step in (steps if short_term is None else short_term)],
        'long_term': [step[bn] for step in long_term],
        'product_checks': [step[bn] for step in product_checks],
        'sources': [*sources, *([directory] if status in ('registry_reference', 'field_management', 'label') else [])],
        'products': list(products),
    }


def _blight_steps(crop, condition):
    if condition == 'early':
        short_term = (
            ('Check the oldest lower leaves in several rows for dry brown spots with rings. Mark where you find new spots.',
             'কয়েকটি সারির নিচের পুরোনো পাতায় বলয়ের মতো শুকনো বাদামি দাগ খুঁজুন। নতুন দাগের স্থান চিহ্নিত করুন।'),
            ('Water at the base and wait for the leaves to dry before handling plants or pruning.',
             'গোড়ায় পানি দিন। গাছ ধরার বা পাতা ছাঁটার আগে পাতা শুকাতে দিন।'),
            ('If early blight is confirmed and confined to a few leaves, remove those leaves when dry and clean the tools before moving to another plant.',
             'আগাম ধসা নিশ্চিত হলে এবং কয়েকটি পাতায় সীমিত থাকলে, শুকনো অবস্থায় ওই পাতাগুলো সরিয়ে অন্য গাছে যাওয়ার আগে যন্ত্র পরিষ্কার করুন।'),
        )
        long_term = (
            ('Scout regularly for fresh spots on younger leaves and record whether affected rows are increasing.',
             'কচি পাতায় নতুন দাগ হচ্ছে কি না নিয়মিত দেখুন এবং আক্রান্ত সারি বাড়ছে কি না লিখে রাখুন।'),
            ('Use mulch to reduce soil splash. After harvest, remove infected residues and volunteer plants from the plot.',
             'মাটির ছিটা কমাতে মালচ দিন। ফসল তোলার পর আক্রান্ত অবশিষ্টাংশ ও নিজে থেকে গজানো গাছ জমি থেকে সরান।'),
            ('For the next planting, use healthy planting material and plan a rotation away from tomato, potato and their relatives.',
             'পরের বার সুস্থ বীজ বা চারা নিন এবং টমেটো, আলু ও এদের গোত্রের বাইরের ফসল দিয়ে পর্যায়ক্রমে চাষের পরিকল্পনা করুন।'),
        )
        return short_term, long_term

    short_term = (
        ('Check leaves and stems in damp, shaded parts of the field and on nearby plants. Photograph both sides of leaves with fresh lesions.',
         'জমির ভেজা, ছায়াযুক্ত অংশ ও আশপাশের গাছের পাতা ও কাণ্ড দেখুন। নতুন দাগ থাকা পাতার দুই পাশের ছবি তুলুন।'),
        ('Mark affected rows, avoid handling wet foliage and keep tools used there separate until they can be cleaned.',
         'আক্রান্ত সারি চিহ্নিত করুন, ভেজা পাতা ধরবেন না এবং ওই অংশের যন্ত্র পরিষ্কার করার আগ পর্যন্ত আলাদা রাখুন।'),
        ('If dark wet-looking patches are spreading quickly or have reached stems, contact a local extension officer today.',
         'ভেজা মতো কালচে দাগ দ্রুত ছড়ালে বা কাণ্ডে পৌঁছালে আজই স্থানীয় কৃষি কর্মকর্তার সঙ্গে যোগাযোগ করুন।'),
    )
    planting = (('At harvest, separate damaged tubers and keep seed from affected fields out of next season’s planting stock. Buy certified seed potatoes.',
                 'ফসল তোলার সময় ক্ষতিগ্রস্ত কন্দ আলাদা করুন এবং পরের মৌসুমে আক্রান্ত জমির আলু বীজ হিসেবে রাখবেন না। প্রত্যয়িত বীজ আলু কিনুন।')
                if crop == 'potato' else
                ('Start the next crop with healthy transplants and ask your extension officer which locally available varieties have better late blight resistance.',
                 'পরের ফসল সুস্থ চারা দিয়ে শুরু করুন। স্থানীয়ভাবে পাওয়া কোন জাত নাবি ধসা বেশি সহ্য করতে পারে তা কৃষি কর্মকর্তার কাছে জেনে নিন।'))
    return short_term, (
        ('Watch for new patches after cool, foggy or rainy weather. Water near the soil and improve airflow so leaves dry faster.',
         'শীতল, কুয়াশাচ্ছন্ন বা বৃষ্টির পর নতুন দাগ খুঁজুন। মাটির কাছে পানি দিন এবং বাতাস চলাচল বাড়ান যাতে পাতা দ্রুত শুকায়।'),
        ('Remove volunteer potato and tomato plants and keep discarded tubers away from production areas.',
         'নিজে থেকে গজানো আলু ও টমেটো গাছ সরিয়ে ফেলুন এবং ফেলে দেওয়া আলুর কন্দ চাষের জমি থেকে দূরে রাখুন।'),
        planting,
    )


def _blight_card(crop, condition, locale, from_photo=False):
    bn = locale == 'bn'
    products = REGISTRY_EXAMPLES.get((crop, condition), ())
    disease = ('early blight' if condition == 'early' else 'late blight', 'আগাম ধসা' if condition == 'early' else 'নাবি ধসা')
    guide = EARLY_GUIDE if condition == 'early' else LATE_GUIDE
    fields = (_source('মাঠ ব্যবস্থাপনার নির্দেশিকা' if bn else 'Field management reference', guide),)
    if crop == 'potato' and condition == 'late':
        fields += (_source('বারি আলুর নাবি ধসা নির্দেশিকা' if bn else 'BARI potato late blight guide', BARI_POTATO_LATE),)
    fields += tuple(_source(f'{"ডিএই নিবন্ধন" if bn else "DAE register"} · {item["registration"]}',
                            item['source_url']) for item in products)
    if from_photo:
        summary = (f'The photo suggests {disease[0]}. Ask a local agricultural extension officer to confirm it before choosing a treatment.',
                   f'ছবিতে {disease[1]}র সম্ভাবনা দেখা যাচ্ছে। প্রতিকার বাছার আগে স্থানীয় কৃষি কর্মকর্তার মাধ্যমে লক্ষণ মিলিয়ে নিন।')
    else:
        summary = (f'These options apply when {disease[0]} is confirmed for {crop}.',
                   f'{"টমেটো" if crop == "tomato" else "আলু"}তে {disease[1]} নিশ্চিত হলে এই তথ্য প্রযোজ্য।')
    steps = [
        ('Check several plants and water at soil level so the leaves stay dry.',
         'কয়েকটি গাছ পরীক্ষা করুন এবং পাতা শুকনো রাখতে মাটির কাছে পানি দিন।'),
    ]
    if products:
        steps.append(('Show the registration number to your extension officer. Verify the current Bangladesh label for the crop, disease and waiting period before harvest.',
                      'নিবন্ধন নম্বরটি কৃষি কর্মকর্তাকে দেখান। বর্তমান বাংলাদেশি লেবেলে ফসল, রোগ ও ফসল তোলার আগের অপেক্ষার সময় মিলিয়ে নিন।'))
    else:
        steps.append(('Ask the extension officer to check the current DAE list for a fungus-control product labeled for this crop and disease.',
                      'এই ফসল ও রোগের জন্য ডিএইর বর্তমান তালিকায় অনুমোদিত ছত্রাকনাশক কৃষি কর্মকর্তার মাধ্যমে যাচাই করুন।'))
    short_term, long_term = _blight_steps(crop, condition)
    return _card('registry_reference' if products else 'field_management', crop, locale, summary, steps,
                 fields, products, condition, short_term=short_term, long_term=long_term,
                 product_checks=PRODUCT_CHECKS if products else ())


def _storage_card(crop, locale, *, harvested=False):
    summary = ('For harvested produce, sort the affected items before deciding how to handle the batch.',
               'তোলা ফসলে ক্ষতিগ্রস্ত ফল বা কন্দ আগে আলাদা করুন, তারপর চালানটি কীভাবে রাখবেন ঠিক করুন।')
    short_term = [
        ('If harvested, separate damaged items and check the rest of the lot before putting sound produce into storage.',
         'ফসল তোলা হয়ে থাকলে ক্ষতিগ্রস্ত ফল বা কন্দ আলাদা করুন। ভালো ফসল সংরক্ষণের আগে বাকি চালান পরীক্ষা করুন।'),
    ]
    long_term = [
        ('Reduce bruising at the next harvest. Use clean crates, keep lots separate and check stored produce for spreading rot.',
         'পরের বার ফসল তোলার সময় আঘাত কমান। পরিষ্কার ঝুড়ি ব্যবহার করুন, চালান আলাদা রাখুন এবং সংরক্ষিত ফসলে পচন ছড়াচ্ছে কি না দেখুন।'),
    ]
    if not harvested:
        summary = ('Choose the steps that fit where the damage appeared, on the plant or after harvest.',
                   'ক্ষতি গাছে দেখা দিয়েছে নাকি ফসল তোলার পরে, সে অনুযায়ী করণীয় বেছে নিন।')
        short_term.append(('If still growing, mark affected plants, check nearby fruit or tubers, and take photos of the leaves and whole plant for your extension officer.',
                           'ফসল এখনো বাড়তে থাকলে আক্রান্ত গাছ চিহ্নিত করুন, আশপাশের ফল বা কন্দ দেখুন এবং কৃষি কর্মকর্তার জন্য পাতা ও পুরো গাছের ছবি তুলুন।'))
        long_term.append(('Recheck marked plants for new damage before harvesting and keep the affected produce separate during harvest.',
                          'ফসল তোলার আগে চিহ্নিত গাছে নতুন ক্ষতি হচ্ছে কি না দেখুন এবং তোলার সময় ক্ষতিগ্রস্ত ফসল আলাদা রাখুন।'))
    return _card('storage', crop, locale, summary, short_term, [_source('FAO', STORAGE_GUIDE)], long_term=long_term)


def _tomato_foliar_card(condition, locale):
    name = _condition_name(condition)
    for aliases, (en, bn), guide, short_term, long_term in TOMATO_FOLIAR_PLANS:
        if name in aliases:
            return _card(
                'field_management', 'tomato', locale,
                (f'The photo suggests {en}. Ask an agricultural extension officer to confirm the cause before choosing a treatment.',
                 f'ছবিতে {bn} হওয়ার সম্ভাবনা দেখা যাচ্ছে। প্রতিকার বাছার আগে কৃষি কর্মকর্তার মাধ্যমে কারণ নিশ্চিত করুন।'),
                short_term, [_source('মাঠ ব্যবস্থাপনার নির্দেশিকা' if locale == 'bn' else 'Field management reference', guide)],
                condition=aliases[0], long_term=long_term,
            )
    return None


def _virus_card(crop, locale):
    guide = VIRUS_GUIDE if crop == 'tomato' else POTATO_LEAF_ROLL
    planting = (('Use healthy tomato seedlings next season and discuss resistant varieties with your extension officer once the virus is identified.',
                 'পরের মৌসুমে সুস্থ টমেটো চারা ব্যবহার করুন। ভাইরাস শনাক্ত হলে সহনশীল জাত নিয়ে কৃষি কর্মকর্তার সঙ্গে কথা বলুন।')
                if crop == 'tomato' else
                ('Use certified seed potatoes next season and keep tubers from suspect plants out of the seed lot.',
                 'পরের মৌসুমে প্রত্যয়িত বীজ আলু ব্যবহার করুন এবং সন্দেহজনক গাছের কন্দ বীজের চালানে রাখবেন না।'))
    return _card(
        'nonchemical', crop, locale,
        ('The pattern could fit a virus. Focus on stopping spread while an extension officer checks the cause.',
         'লক্ষণ ভাইরাসের সঙ্গে মিলতে পারে। কৃষি কর্মকর্তা কারণ পরীক্ষা করার সময় ছড়ানো কমানোর দিকে নজর দিন।'),
        (
            ('Mark the affected plants and compare symptoms on younger leaves and nearby plants. Send photos of the whole plant and close-ups to your extension officer.',
             'আক্রান্ত গাছ চিহ্নিত করে কচি পাতা ও আশপাশের গাছে লক্ষণ তুলনা করুন। পুরো গাছ ও কাছ থেকে তোলা ছবি কৃষি কর্মকর্তাকে দিন।'),
            ('Clean hands and tools before working on healthy plants. Ask your adviser whether removal or a check for insects that spread the virus is needed.',
             'সুস্থ গাছে কাজের আগে হাত ও যন্ত্র পরিষ্কার করুন। গাছ সরানো বা ভাইরাস ছড়াতে পারে এমন পোকা পরীক্ষা করা দরকার কি না কৃষি কর্মকর্তাকে জিজ্ঞেস করুন।'),
        ),
        [_source('ভাইরাস ব্যবস্থাপনার নির্দেশিকা' if locale == 'bn' else 'Plant virus reference', guide)],
        long_term=(
            ('Scout for new symptoms and control weeds near affected rows. Keep suspect plants out of the next planting material.',
             'নতুন লক্ষণ নিয়মিত খুঁজুন এবং আক্রান্ত সারির কাছে আগাছা নিয়ন্ত্রণ করুন। সন্দেহজনক গাছ পরের ফসলের বীজ বা চারা হিসেবে রাখবেন না।'),
            planting,
        ),
    )


def guidance_for_screening(result, locale):
    crop = _normalize(result.get('crop'))
    assessment = result.get('assessment') or {}
    classification = result.get('classification') or {}
    raw = str(classification.get('top_label') or '')
    label_crop, separator, local_condition = raw.partition('___')
    part = assessment.get('part')
    if part == 'produce' or (result.get('model') or {}).get('model_id') == 'agrodoctor-research-produce':
        return _storage_card(crop, locale)
    if assessment.get('outcome') == 'no_visible_damage' or (classification.get('abstained') is False and _normalize(local_condition) == 'healthy'):
        return _card('monitor', crop, locale,
                     ('No visible finding currently supports a crop protection treatment. Keep checking the crop.',
                      'বর্তমান ছবিতে বালাইনাশক ব্যবহারের পক্ষে স্পষ্ট লক্ষণ নেই। ফসল পর্যবেক্ষণ চালিয়ে যান।'),
                     [('Compare several plants in the plot and inspect both sides of older and younger leaves.',
                       'জমির কয়েকটি গাছ তুলনা করে পুরোনো ও কচি পাতার দুই পাশ পরীক্ষা করুন।')],
                     long_term=[('Scout regularly and photograph fresh spots or wilting if they appear.',
                                 'নিয়মিত ফসল দেখুন এবং নতুন দাগ বা ঢলে পড়া দেখা দিলে ছবি তুলুন।')])
    supported = (classification.get('abstained') is False and not result.get('quality_flags')
                 and not (result.get('meta') or {}).get('is_simulated'))
    if assessment:
        supported = (supported and part == 'leaf' and assessment.get('outcome') == 'possible_condition'
                     and assessment.get('crop_match') == 'match' and bool(assessment.get('distinguishing_sign')))
        condition = assessment.get('condition')
    else:
        supported = supported and bool(separator) and _normalize(label_crop) == crop
        condition = local_condition
    condition = _normalize(condition)
    if supported and crop in ('potato', 'tomato'):
        if key := _blight_name(condition):
            return _blight_card(crop, key, locale, from_photo=True)
        if VIRAL.search(condition):
            return _virus_card(crop, locale)
        if crop == 'tomato' and (card := _tomato_foliar_card(condition, locale)):
            return card
    return _card('uncertain', crop, locale,
                 ('There is not enough crop and disease evidence here to identify a treatment option.',
                  'প্রতিকারের বিকল্প বাছতে ফসল ও রোগের নির্ভরযোগ্য তথ্য এখনো যথেষ্ট নয়।'),
                 [('Show clear photos of the affected part and the whole plant to your local agricultural extension officer.',
                   'আক্রান্ত অংশ ও পুরো গাছের পরিষ্কার ছবি স্থানীয় কৃষি কর্মকর্তাকে দেখান।'),
                  ('Note which leaves or plants first changed and whether nearby plants show the same symptoms.',
                   'কোন পাতা বা গাছে আগে পরিবর্তন এসেছে এবং পাশের গাছে একই লক্ষণ আছে কি না লিখে রাখুন।')],
                 long_term=[('Track changes on the same marked plants. Seek an in-person review if symptoms reach new plants or stems.',
                             'একই চিহ্নিত গাছে পরিবর্তন লক্ষ্য করুন। নতুন গাছ বা কাণ্ডে লক্ষণ ছড়ালে সরাসরি কৃষি কর্মকর্তার পরামর্শ নিন।')])


def guidance_by_language(result):
    return {lang: guidance_for_screening(result, lang) for lang in ('en', 'bn')}


def chat_treatment(question, locale, crops, saved_guidance, continuing):
    """Handle product questions locally so generated text cannot invent a product or a dose."""
    text = _normalize(question)
    if NON_CROP.search(text):
        return None
    asks_treatment = TREATMENT.search(text)
    dose = DOSAGE.search(text)
    if not (asks_treatment or (continuing and dose)):
        return None
    if not (crops or saved_guidance or continuing or re.search(r'pesticide|fungicide|insecticide|বালাইনাশক|ছত্রাকনাশক|কীটনাশক', text)):
        return None
    crop = next(iter(crops)) if len(crops) == 1 else ''
    if dose:
        return _card('label', crop, locale,
                     ('Check the exact product’s current label with a local agricultural extension officer for the approved use, protective equipment and harvest waiting period.',
                      'অনুমোদিত ব্যবহার, সুরক্ষা সরঞ্জাম ও ফসল তোলার অপেক্ষার সময় জানতে নির্দিষ্ট পণ্যের বর্তমান লেবেল কৃষি কর্মকর্তার সঙ্গে মিলিয়ে নিন।'))
    if HARVESTED.search(text):
        return _storage_card(crop, locale, harvested=True)
    hits = {key for key, labels in BLIGHTS.items() if any(_mentions_blight(text, label) for label in labels)}
    ambiguous = re.search(
        r'\b(?:early|late)\s*(?:and|or|[&/])\s*(?:early|late)\s+blight\b'
        r'|(?:আগাম|নাবি|নাবী)\s*(?:বা|ও|এবং|/)\s*(?:আগাম|নাবি|নাবী)\s+ধ[্ব]?সা',
        text,
    )
    if saved_guidance:
        if ((not crops or crops == {saved_guidance['crop']}) and not ambiguous
                and (not hits or not saved_guidance['condition'] or hits == {saved_guidance['condition']})):
            return saved_guidance
        return _card('uncertain', crop, locale,
                     ('The saved screening and the condition or crop in this question do not match. Ask about the saved crop or review a matching case.',
                      'সংরক্ষিত পরীক্ষা ও এই প্রশ্নের ফসল বা রোগ মেলেনি। সংরক্ষিত ফসল নিয়ে প্রশ্ন করুন অথবা মেলে এমন পরীক্ষা খুলুন।'))
    if crop == 'tomato' and 'blossom end rot' in text:
        return _card('nonchemical', crop, locale,
                     ('Blossom-end rot is a growing disorder. Keep soil moisture even while the fruit develops.',
                      'ব্লসম-এন্ড রট ফলের বৃদ্ধিজনিত সমস্যা। ফল বড় হওয়ার সময় মাটির আর্দ্রতা সমান রাখুন।'),
                     sources=[_source('Tomato disorders reference', TOMATO_DISORDERS)])
    if crop in ('potato', 'tomato') and len(hits) == 1 and not ambiguous:
        return _blight_card(crop, next(iter(hits)), locale)
    return _card('uncertain', crop, locale,
                 ('What crop and confirmed condition are you treating? Share the result or ask an agricultural extension officer to confirm the cause.',
                  'কোন ফসল ও কোন নিশ্চিত সমস্যা নিয়ে জানতে চান? পরীক্ষার ফল দিন বা কৃষি কর্মকর্তার মাধ্যমে কারণ নিশ্চিত করুন।'))
