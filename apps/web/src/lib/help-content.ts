// The text of the how-to-play page, the FAQ and the licenses page, in both languages. Like the privacy policy these
// are documents, so they live here (one copy per language) and not in the message catalogs. Keep them true to
// what the app does; where something is not decided yet it says so instead of inventing it.

/** A step of the guide. The page an editor writes has only titles and texts; the parts, pictures and links are the built-in guide's. */
export interface Step {
  title: string;
  text: string;
  /** The part of the day that begins with this step. */
  part?: string;
  /** What is shown beside it (components/pages/GuideView.tsx), and where to find that in the app. */
  picture?: "course" | "access" | "offline" | "navigation" | "stamp" | "book" | "register";
  caption?: string;
  link?: { href: string; label: string };
}
export interface Faq {
  question: string;
  answer: string;
  /** The group that begins with this question. As in Step, only the built-in questions have it, `onGuide` and `link`. */
  group?: string;
  /** A problem met on the trail: shown on the guide too. */
  onGuide?: true;
  link?: { href: string; label: string };
}
export interface Credit {
  name: string;
  text: string;
  url?: string;
}
export interface Help {
  guideTitle: string;
  guideIntro: string;
  steps: Step[];
  guideNote: string;
  faqTitle: string;
  faqs: Faq[];
  licensesTitle: string;
  licensesIntro: string;
  credits: Credit[];
}

const ja: Help = {
  guideTitle: "ガイド",
  guideIntro: "コース選びから記録の保存まで、当日の流れに沿ってご案内します。",
  steps: [
    { part: "出かける前", title: "コースを選ぶ", text: "距離や時間、高低差、見どころを見比べて選べます。", picture: "course", link: { href: "/routes", label: "コース一覧を見る" } },
    { title: "行き方を調べる", text: "最寄りの駅やバス停から始点までの道順を確認できます。電車・バスの時刻はGoogleマップで調べられます。", picture: "access", caption: "コースのページにあるボタン" },
    { title: "地図を保存する", text: "コース上では電波が届かない場所があります。出発前に保存しておくと、オフラインでも地図を表示できます。", picture: "offline", caption: "コースのページにあるボタン" },
    { part: "歩く日", title: "ナビを開始する", text: "次の曲がり角と、次のスポットまでの距離を地図と音声で案内します。ナビ中は画面が消えないため、電池の残量にご注意ください。", picture: "navigation", caption: "コースのページとマップにあるボタン" },
    { title: "スタンプを押す", text: "スポットの近くで「スタンプを押す」をタップします。電波が届かない場所で押したスタンプは、通信が回復すると自動で送信されます。", picture: "stamp", caption: "スポットのページとナビの画面にあるボタン" },
    { part: "歩いたあと", title: "納経帳を見る", text: "集めたスタンプは「スタンプ」のページに残ります。コース内のすべてのスポットで集めると、そのコースのバッジを獲得できます。", picture: "book", caption: "最新のスタンプ", link: { href: "/rallies", label: "スタンプを見る" } },
    { title: "アカウントを登録する", text: "登録前のスタンプは、お使いのブラウザにのみ保存されます。アカウントを登録すると、機種変更後も記録を引き継げるほか、コンプリート証も発行できます。", picture: "register" },
  ],
  guideNote: "山間部は電波がつながりにくい場合があります。出かける前に、公式の最新情報をご確認ください。",
  faqTitle: "よくあるご質問",
  faqs: [
    {
      group: "歩いているとき",
      question: "位置情報を許可できません",
      onGuide: true,
      answer:
        "スマートフォンの設定で、お使いのブラウザの位置情報を「許可」にしてから、もう一度お試しください。位置情報は、現在地の表示、ナビの案内、スタンプの獲得に使用します。",
    },    {
      question: "スタンプが押せません",
      onGuide: true,
      answer:
        "スポットに近づき、空の開けた場所でもう一度お試しください。木や建物に囲まれた場所では、現在地がずれることがあります。通行止めなどで閉鎖中のスポットでは押せません。別の場所で獲得できる場合は、スポットのページでご案内しています。",
    },    {
      question: "山の中で電波がつながりません",
      onGuide: true,
      answer:
        "電波が届かない場所でもスタンプは押せます。スタンプは端末に保存され、通信が回復すると自動で送信されます。押してから48時間を過ぎると受け付けられないため、下山後にこのサイトを開いてご確認ください。地図は、出発前にコースのページの「オフライン」から保存しておくと、電波がなくても表示できます。",
    },    {
      group: "スタンプの記録",
      question: "集めたスタンプが見当たりません",
      answer:
        "登録したときと同じ方法でログインしているかご確認ください。別の方法で登録すると、別のアカウントになる場合があります。\n\n登録せずに集めたスタンプは、そのとき使ったブラウザにのみ保存されています。同じ端末の同じブラウザで開いてください。",
      link: { href: "/profile", label: "プロフィールを開く" },
    },
    {
      question: "登録なしでも集められますか",
      answer:
        "はい、集められます。ただし、スタンプはお使いのブラウザにのみ保存されます。LINEやInstagramなどのアプリ内で開いた場合や、プライベートモードでは保存されないため、SafariまたはChromeで開いてください。",
    },
    {
      question: "機種変更後も引き継げますか",
      answer:
        "アカウントを登録すると、新しい端末でログインするだけで引き継げます。登録前に集めたスタンプも、アカウントに移せます。",
      link: { href: "/register", label: "新規登録" },
    },
    {
      question: "何日かに分けて集められますか",
      answer:
        "はい。獲得したスタンプは残るため、何回かに分けて集められます。続きは「スタンプ」のページで確認できます。",
      link: { href: "/rallies", label: "スタンプを見る" },
    },
    {
      group: "設定とアカウント",
      question: "文字を大きくできますか",
      answer:
        "「メニュー」の「表示設定」で、文字とボタンの大きさを変更できます。",
      link: { href: "/settings", label: "表示設定を開く" },
    },
    {
      question: "アカウントを削除したい",
      answer:
        "「プロフィール」の「アカウントを削除する」から手続きできます。3日以内であれば取り消せます。3日を過ぎると、アカウントとすべての記録が削除され、元に戻せません。",
      link: { href: "/profile", label: "プロフィールを開く" },
    },
  ],
  licensesTitle: "ライセンス情報",
  licensesIntro: "このアプリは、次のものを使っています。",
  credits: [
    {
      name: "地図",
      text: "国土地理院（地理院タイル）。標準地図、陰影起伏図、色別標高図を使っています。",
      url: "https://maps.gsi.go.jp/development/ichiran.html",
    },
    { name: "地図の表示", text: "MapLibre GL JS（BSDライセンス）。" },
    {
      name: "道すじの作成",
      text: "コースの線を、歩ける道に沿わせるときに、OpenRouteServiceを使います。道のデータは、OpenStreetMapの協力者のもの（ODbLライセンス）です。",
      url: "https://www.openstreetmap.org/copyright",
    },
    {
      name: "府県の紋章",
      text: "大阪府・奈良県・和歌山県の紋章の図は、ウィキメディア・コモンズの図を使っています（著作権のないものとされています）。どの府県かを示すためだけに使います。",
    },
    { name: "そのほか", text: "ほかのソフトウェアのライセンスは、公開までに、ここに一覧にします。" },
  ],
};

const en: Help = {
  guideTitle: "Guides",
  guideIntro: "From choosing a course to keeping your stamps, in the order of the day.",
  steps: [
    { part: "Before you go", title: "Choose a course", text: "Compare the distance, time, climb and highlights of each course.", picture: "course", link: { href: "/routes", label: "See all courses" } },
    { title: "Look up how to get there", text: "See the way from the nearest station or bus stop to the start. Train and bus times are on Google Maps.", picture: "access", caption: "This button is on the course page" },
    { title: "Save the map", text: "Some parts of the courses have no signal. Save the map before you set out and you can see it offline.", picture: "offline", caption: "This button is on the course page" },
    { part: "On the day", title: "Start navigation", text: "The map and a voice guide you to the next turn and tell you how far the next spot is. The screen stays on during navigation, so keep an eye on your battery.", picture: "navigation", caption: "This button is on the course page and the map" },
    { title: "Collect the stamp", text: "Tap the stamp button when you are near the spot. A stamp collected without a signal is sent automatically once you are back online.", picture: "stamp", caption: "This button is on the spot page and the navigation screen" },
    { part: "After the walk", title: "Open your stamp book", text: "Your stamps are kept on the Stamps page. Collect every stamp on a course to earn its badge.", picture: "book", caption: "Your latest stamp", link: { href: "/rallies", label: "See your stamps" } },
    { title: "Create an account", text: "Without an account, stamps are kept only in this browser. With one, you keep your record when you change phones, and you can get a certificate.", picture: "register" },
  ],
  guideNote: "Signal can be weak in the mountains. Check the latest official information before you go.",
  faqTitle: "FAQ",
  faqs: [
    {
      group: "On the trail",
      question: "I cannot allow location",
      onGuide: true,
      answer:
        "In your phone's settings, set location to \"Allow\" for your browser, then try again. Your location is used to show where you are, to guide you and to collect stamps.",
    },    {
      question: "I cannot collect the stamp",
      onGuide: true,
      answer:
        "Go closer to the spot and try again under open sky. Among trees and buildings your position can be off. A spot that is closed gives no stamp; if you can get it at another place, the spot's page says where.",
    },    {
      question: "There is no signal in the mountains",
      onGuide: true,
      answer:
        "You can collect stamps without a signal. They are kept on your phone and sent automatically once you are back online. They are not accepted more than 48 hours after you collect them, so open this site when you are down from the mountain. The map also works without a signal if you save it before you go, with \"Offline\" on the course page.",
    },    {
      group: "Your stamps",
      question: "I cannot find my stamps",
      answer:
        "Check that you are signed in the same way as when you registered. Registering another way can create a separate account.\n\nStamps collected without an account are kept only in the browser you used then. Open this site in the same browser on the same device.",
      link: { href: "/profile", label: "Open your profile" },
    },
    {
      question: "Can I collect stamps without an account?",
      answer:
        "Yes. They are kept only in your browser, though. Nothing is kept when the page is opened inside an app such as LINE or Instagram, or in private mode, so please use Safari or Chrome.",
    },
    {
      question: "Can I keep my stamps when I change phones?",
      answer:
        "Yes, with an account: just sign in on the new phone. Stamps collected before you registered can be moved to your account too.",
      link: { href: "/register", label: "Register" },
    },
    {
      question: "Can I collect stamps over several days?",
      answer:
        "Yes. The stamps you have collected stay, so you can come back as often as you like. The Stamps page shows where you left off.",
      link: { href: "/rallies", label: "See your stamps" },
    },
    {
      group: "Settings and account",
      question: "Can I make the text larger?",
      answer:
        "Yes. Open the menu and choose \"Display settings\" to change the size of the text and buttons.",
      link: { href: "/settings", label: "Open settings" },
    },
    {
      question: "I want to delete my account",
      answer:
        "On your profile, choose \"Delete account\". You can cancel within 3 days. After that, your account and all your records are erased for good.",
      link: { href: "/profile", label: "Open your profile" },
    },
  ],
  licensesTitle: "Licenses",
  licensesIntro: "This app uses the following.",
  credits: [
    {
      name: "Map",
      text: "Geospatial Information Authority of Japan (GSI Tiles): the standard map, hillshade and relief map.",
      url: "https://maps.gsi.go.jp/development/ichiran.html",
    },
    { name: "Map display", text: "MapLibre GL JS (BSD license)." },
    {
      name: "Route lines",
      text: "When a route line is made to follow walkable paths, OpenRouteService is used. The path data is from OpenStreetMap contributors (ODbL license).",
      url: "https://www.openstreetmap.org/copyright",
    },
    {
      name: "Prefecture emblems",
      text: "The emblems of Osaka, Nara and Wakayama are the drawings from Wikimedia Commons, which marks them as having no copyright. They are used only to show which prefecture a course is in.",
    },
    { name: "Others", text: "The licenses of other software will be listed here before the app is published." },
  ],
};

export function helpContent(locale: string): Help {
  return locale === "ja" ? ja : en;
}
