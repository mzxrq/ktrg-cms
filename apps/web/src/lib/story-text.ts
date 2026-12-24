// The story page, in our own words (docs/landing-story-design.md). It replaces the copy of the official page; the facts
// come from the Katsuragi Shugendō Japan Heritage site, which is credited on the page. Plain strings only. `{km}` is
// filled in from lib/rally.ts so the length is written in one place.

export const STORY_SOURCE_URL = "https://katsuragisyugen-nihonisan.com/story/";

import { pickPair } from "./pick-text";

type Pair = { ja: string; en: string; th?: string };
export type StorySection = { heading: Pair; paragraphs: Pair[] };

export const STORY_SECTIONS: StorySection[] = [
  {
    heading: { ja: "修験道は、ここから始まった", en: "Where Shugendō began", th: "จุดเริ่มต้นแห่งวิถีชูเก็นโด" },
    paragraphs: [
      {
        ja: "大阪と和歌山の境を東西に延びる和泉山脈と、大阪と奈良の境を南北に走る金剛山地。この峰々の一帯が「葛城」です。全長は約{km}km。古くから神々の宿る山として敬われてきました。",
        en: "The Izumi Mountains stretch east to west along the border of Osaka and Wakayama, while the Kongō Range runs north to south between Osaka and Nara. Together, these ridges form Katsuragi—spanning roughly {km} km—and have long been revered as sacred mountains where deities dwell.",
        th: "เทือกเขาอิซุมิทอดตัวจากตะวันออกไปตะวันตกตามแนวพรมแดนโอซาก้าและวากายามะ ส่วนทิวเขาคองโกทอดยาวจากเหนือจรดใต้กั้นระหว่างโอซาก้าและนารา แนวสันเขาเหล่านี้รวมเรียกว่า “คัตสึรางิ” มีความยาวรวมประมาณ {km} กม. และได้รับการเคารพบูชามาแต่โบราณในฐานะขุนเขาศักดิ์สิทธิ์อันเป็นที่สถิตของเทพเจ้า",
      },
      {
        ja: "7世紀、現在の奈良県御所市のあたりに生まれた役行者{えんのぎょうじゃ}は、修験道を開いた人物と伝えられています。その役行者が最初に修行を重ねた山が、この葛城でした。",
        en: "In the 7th century, En no Gyōja, traditionally regarded as the founder of Shugendō, was born near what is now Gose in Nara Prefecture. Katsuragi is where he first devoted himself to ascetic training.",
        th: "ในศตวรรษที่ 7 เอ็นโนะเกียวจะ (En no Gyōja) ซึ่งถือกำเนิดในบริเวณเมืองโกเสะ จังหวัดนาราในปัจจุบัน ได้รับการกล่าวขานว่าเป็นผู้ก่อตั้งวิถีชูเก็นโด และขุนเขาคัตสึรางิแห่งนี้ก็คือสถานที่แรกที่ท่านได้ทุ่มเทบำเพ็ญตบะฝึกฝนตน",
      },
      {
        ja: "後に修行の場を大峯山へ移したとされ、葛城と大峯は、修験者にとってどちらも欠かせない行場となりました。",
        en: "He is later said to have moved his practice to Mount Ōmine, and ever since, both Katsuragi and Ōmine have been considered essential training grounds for Shugendō practitioners.",
        th: "ต่อมาเล่ากันว่าท่านได้ย้ายสถานที่บำเพ็ญเพียรไปยังภูเขาโอมิเนะ นับแต่นั้นมา ทั้งคัตสึรางิและโอมิเนะจึงกลายเป็นสถานที่ฝึกตนอันสำคัญยิ่งที่ผู้บำเพ็ญพรตชูเก็นโดไม่อาจขาดได้",
      },
      {
        ja: "役行者は、法華経の八巻二十八品を一品ずつ山に埋めたと伝わります。その場所が「経塚」です。1番から28番までの経塚と、滝や巨石、寺社を巡る修行を「葛城修験」と呼びます。",
        en: "Tradition holds that En no Gyōja buried the 28 chapters of the Lotus Sutra one by one across these mountains. Each burial site is known as a sutra mound (kyōzuka), numbered 1 through 28. The ascetic practice of walking these mounds—along with waterfalls, massive rocks, temples, and shrines—is called Katsuragi Shugen.",
        th: "ตามตำนานเล่าว่า เอ็นโนะเกียวจะได้บรรจุสัทธรรมปุณฑริกสูตรทั้ง 8 ผูก 28 บท ฝังไว้ตามจุดต่างๆ บนภูเขาทีละบท สถานที่เหล่านั้นเรียกว่า “เคียวซึกะ” (เนินฝังพระสูตร) การเดินจาริกบำเพ็ญตนไปตามเนินฝังพระสูตรทั้ง 28 แห่ง พร้อมกับน้ำตก หินผาขนาดใหญ่ วัด และศาลเจ้า เรียกว่า “คัตสึรางิชูเก็น”",
      },
    ],
  },
  {
    heading: { ja: "海から始まる道", en: "A trail that begins at the sea", th: "เส้นทางที่เริ่มต้นจากท้องทะเล" },
    paragraphs: [
      {
        ja: "旅は海から始まります。1番目の経塚「序品窟{じょほんくつ}」は、和歌山市加太の沖に浮かぶ友ヶ島のひとつ、虎島にあります。",
        en: "The journey begins at the sea. The first sutra mound, Johon-kutsu, is a cave on Tora Island, one of the Tomogashima islands off Kada in Wakayama City.",
        th: "การเดินทางเริ่มต้นขึ้นที่ริมทะเล เนินฝังพระสูตรลำดับที่ 1 “ถ้ำโจฮงคุตสึ” (Johon-kutsu) ตั้งอยู่บนเกาะโทระจิมะ หนึ่งในหมู่เกาะโทโมงาชิมะนอกชายฝั่งคาดะ เมืองวากายามะ",
      },
      {
        ja: "船で渡る沖ノ島から、潮が引いたときだけ岩場を歩いて渡れます。山の修行でありながら、最初の一歩は海辺から始まります。出かける前に、潮の満ち引きと公式サイトの最新情報を確認してください。",
        en: "From Oki Island, where boats arrive, you can cross the rocky shore on foot—but only at low tide. Though it is a mountain ascetic tradition, the very first step begins by the sea. Be sure to check tide times and official updates before visiting.",
        th: "จากเกาะโอกิโนะชิมะซึ่งมีเรือข้ามฟากไปถึง คุณสามารถเดินเท้าข้ามโขดหินไปยังเกาะโทระจิมะได้เฉพาะช่วงน้ำลงเท่านั้น แม้จะเป็นวิถีแห่งการบำเพ็ญเพียรบนขุนเขา แต่ก้าวแรกกลับเริ่มต้นที่ชายฝั่งทะเล กรุณาตรวจสอบเวลาน้ำขึ้นน้ำลงและข้อมูลล่าสุดจากเว็บไซต์ทางการก่อนออกเดินทาง",
      },
    ],
  },
  {
    heading: { ja: "里の人とともに", en: "Alongside the local villages", th: "เคียงข้างผู้คนในชุมชน" },
    paragraphs: [
      {
        ja: "葛城の山々はそれほど標高が高くなく、すぐそばに集落があります。そのため修験者は、古くから里の暮らしや信仰と深く結びついてきました。",
        en: "Because the Katsuragi peaks are relatively low and close to local villages, practitioners have long been closely connected to the daily lives and beliefs of the people living at their foot.",
        th: "เทือกเขาคัตสึรางิไม่ได้สูงชันมากนักและตั้งอยู่ใกล้หมู่บ้านเชิงเขา ผู้บำเพ็ญพรตชูเก็นโดจึงมีความผูกพันอย่างลึกซึ้งกับวิถีชีวิตและความเชื่อของชาวบ้านในท้องถิ่นมาตั้งแต่อดีต",
      },
      {
        ja: "特に大阪府の南西部では、田畑を潤す水への祈りが大切にされました。滝や雨乞いの場も行所となり、雨乞いの踊りは、岸和田の葛城踊り、和泉の笹踊りとして今も受け継がれています。",
        en: "In southwestern Osaka in particular, prayers for water to nourish the fields were deeply cherished. Waterfalls and rain-making sites became training grounds, and traditional rain dances still live on today as the Katsuragi Odori in Kishiwada and the Sasa Odori in Izumi.",
        th: "โดยเฉพาะทางตอนใต้ฝั่งตะวันตกของโอซาก้า การสวดภาวนาขอน้ำเพื่อหล่อเลี้ยงเรือกสวนไร่นามีความสำคัญอย่างยิ่ง น้ำตกและสถานที่ขอฝนกลายเป็นจุดบำเพ็ญเพียร และระบำขอฝนก็ยังคงสืบทอดมาจนถึงปัจจุบันในชื่อ “ระบำคัตสึรางิโอโดริ” แห่งคิชิวาดะ และ “ระบำซาสะโอโดริ” แห่งอิซุมิ",
      },
      {
        ja: "修験者を支えたのも里の人々でした。和歌山市加太の向井家は代々修験者を迎える役目を務め、紀の川市の中津川には、最も大切な儀式「葛城灌頂{かつらぎかんじょう}」が行われる行所があります。",
        en: "Local communities also supported the practitioners. For generations, the Mukai family of Kada in Wakayama City has hosted visiting ascetics, while Nakatsugawa in Kinokawa City is home to the sacred site where Katsuragi Kanjō—the tradition's most important ritual—is performed.",
        th: "ชาวบ้านในพื้นที่ยังเป็นกำลังสำคัญที่คอยเกื้อหนุนผู้บำเพ็ญพรต ตระกูลมูไกแห่งคาดะในเมืองวากายามะทำหน้าที่ต้อนรับนักพรตสืบต่อกันมาหลายชั่วอายุคน ขณะที่ย่านนากัตสึกาวะในเมืองคิโนะกาวะเป็นที่ตั้งของสถานที่ศักดิ์สิทธิ์สำหรับประกอบพิธี “คัตสึรางิคันโจ” (Katsuragi Kanjō) ซึ่งเป็นพิธีกรรมที่สำคัญที่สุด",
      },
      {
        ja: "明治初期、神仏分離に伴う廃仏毀釈や修験宗の廃止により、修験道は一時衰退しました。行所や経塚は荒れ、道さえ分からなくなった場所もあります。それでも、里の人々と修験者によって、この道は今日まで守り伝えられてきました。",
        en: "In the early Meiji era, the forced separation of Shinto and Buddhism, the anti-Buddhist movement, and the abolition of the Shugen sect sent Shugendō into decline. Training sites and sutra mounds fell into disrepair, and some trails were lost altogether. Even so, local residents and practitioners kept the tradition alive and passed it down to the present day.",
        th: "ในช่วงต้นยุคเมจิ นโยบายแยกชินโตและพุทธออกจากกัน ขบวนการต่อต้านพุทธศาสนา และการสั่งยุบนิกายชูเก็น ทำให้วิถีชูเก็นโดซบเซาลงชั่วคราว สถานที่ฝึกตนและเนินฝังพระสูตรหลายแห่งถูกทิ้งร้างจนเส้นทางเลือนหายไป ถึงกระนั้น ชาวบ้านและผู้บำเพ็ญพรตก็ได้ร่วมกันอนุรักษ์และสืบทอดเส้นทางสายนี้ไว้จนถึงปัจจุบัน",
      },
    ],
  },
  {
    heading: { ja: "現在の葛城修験、そしてこれから", en: "Katsuragi Shugen, today and tomorrow", th: "คัตสึรางิชูเก็นในวันนี้ และก้าวต่อไป" },
    paragraphs: [
      {
        ja: "現在も多くの修験者が、この地で修行を続けています。大峯山が女人禁制であるのに対し、葛城修験は多くの女性修験者を受け入れてきました。",
        en: "Many practitioners still train along these trails today. While Mount Ōmine has traditionally been closed to women, Katsuragi Shugen has long welcomed female practitioners.",
        th: "ทุกวันนี้ยังคงมีผู้บำเพ็ญพรตจำนวนมากเดินทางมาฝึกตนบนเส้นทางสายนี้ และในขณะที่ภูเขาโอมิเนะยังคงธรรมเนียมห้ามสตรีขึ้นเขา คัตสึรางิชูเก็นกลับเปิดรับผู้บำเพ็ญพรตหญิงมาอย่างยาวนาน",
      },
      {
        ja: "都市のすぐそばにあるのも、この地の特徴です。関西国際空港は目と鼻の先で、大阪の中心部や京都、高野山も遠くありません。尾根道は近畿自然歩道やダイヤモンドトレールとして整備され、多くのハイカーにも親しまれています。",
        en: "Another defining feature of Katsuragi is its proximity to major cities. Kansai International Airport is just around the corner, with central Osaka, Kyoto, and Mount Kōya all within easy reach. Its ridge routes are maintained as part of the Kinki Nature Trail and the Diamond Trail, making them popular with hikers as well.",
        th: "อีกหนึ่งเอกลักษณ์ของคัตสึรางิคือทำเลที่อยู่ใกล้เมืองใหญ่ อยู่ไม่ไกลจากท่าอากาศยานนานาชาติคันไซ และเดินทางจากใจกลางโอซาก้า เกียวโต หรือภูเขาโคยะได้อย่างสะดวก เส้นทางสันเขาได้รับการดูแลเป็นส่วนหนึ่งของเส้นทางศึกษาธรรมชาติคิงกิและเส้นทางไดมอนด์เทรล (Diamond Trail) จึงเป็นที่นิยมในหมู่นักเดินเขาเช่นกัน",
      },
      {
        ja: "歩いていると、滝の音に交じって法螺貝{ほらがい}の響きが聞こえるかもしれません。木立の中にひっそりとたたずむのは、経文が納められた経塚かもしれません。鈴懸{すずかけ}の装束をまとった修験者とすれ違うこともあるでしょう。",
        en: "As you walk, the resonance of a conch shell horn may mingle with the sound of a waterfall. Tucked quietly among the trees, you may come across a sutra mound holding buried scriptures, or even cross paths with a practitioner in traditional suzukake robes.",
        th: "ระหว่างก้าวเดิน คุณอาจได้ยินเสียงสังข์โฮราไกดังกังวานผสานกับเสียงสายน้ำตก อาจได้พบเนินฝังพระสูตรที่ตั้งอยู่อย่างสงบเงียบท่ามกลางแมกไม้ หรืออาจเดินสวนกับผู้บำเพ็ญพรตในชุดซูซูกาเกะแบบดั้งเดิม",
      },
      {
        ja: "修験者の思いと、それを受け止めてきた地域の人々、そして葛城の自然や文化を楽しみに訪れる人々。その行き来が続く限り、葛城修験の歴史はこれからも刻まれていきます。",
        en: "As long as practitioners, the local communities that welcome them, and visitors drawn to Katsuragi's nature and heritage continue to cross paths, the story of Katsuragi Shugen will keep unfolding.",
        th: "ตราบใดที่แรงศรัทธาของผู้บำเพ็ญพรต น้ำใจของผู้คนในท้องถิ่น และผู้มาเยือนที่หลงใหลในธรรมชาติและวัฒนธรรมของคัตสึรางิยังคงมาบรรจบพบกัน เรื่องราวของคัตสึรางิชูเก็นก็จะยังคงถูกจารึกสืบต่อไป",
      },
    ],
  },
];

/**
 * The story's photos, by chapter (the first chapter ends on a sutra mound as well): the team's own, copied from the course
 * and spot pages at 1600 px so each always fits its caption. `credit` shows only in the large view (user, 2026-12-24).
 */
export const STORY_PHOTOS: { src: string; chapter: number; caption: Pair; credit: string }[] = [
  { src: "/story/kisshosoji.jpg", chapter: 0, caption: { ja: "吉祥草寺（奈良県御所市）", en: "Kisshōsō-ji Temple (Gose, Nara)" }, credit: "Kenji Uenaka" },
  { src: "/story/kyozuka-22.jpg", chapter: 0, caption: { ja: "葛城第二十二経塚", en: "The 22nd sutra mound" }, credit: "Kenji Uenaka" },
  { src: "/story/tomogashima.jpg", chapter: 1, caption: { ja: "友ヶ島と地ノ島", en: "Tomogashima and Jinoshima islands" }, credit: "Chaiyapat" },
  { src: "/story/gyojado.jpg", chapter: 2, caption: { ja: "阿字ヶ峰行者堂（和歌山市加太）", en: "Ajigamine Gyōja-dō Hall (Kada, Wakayama)" }, credit: "Chaiyapat" },
  { src: "/story/kuhonji.jpg", chapter: 3, caption: { ja: "九品寺の境内（奈良県御所市）", en: "The grounds of Kuhon-ji Temple (Gose, Nara)" }, credit: "Kenji Uenaka" },
];

/** The course a chapter leads on to, by its number. */
export const STORY_COURSES: Record<number, number> = { 1: 1, 3: 16 };

/** 葛城第1経塚 on the live site: the sea chapter tells how to walk there, so it says when the way is closed. */
export const FIRST_MOUND_ID = "135e6ddd-4af5-41ef-8c63-0d1f577cc379";

/** One paragraph in a language, with the trail length filled in. */
export function storyParagraph(p: Pair, locale: string, km: number): string {
  return pickPair(p, locale).replaceAll("{km}", String(km));
}
