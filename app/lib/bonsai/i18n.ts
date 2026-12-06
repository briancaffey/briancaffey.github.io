// Everything the simulator says, in English, Japanese and Chinese. The
// widget has its own language switch, separate from the site's.

import type { SpeciesId, StyleId, Season } from './species'

export type Lang = 'en' | 'ja' | 'zh'
export const LANGS: Array<{ id: Lang, label: string }> = [{ id: 'en', label: 'EN' }, { id: 'ja', label: '日本語' }, { id: 'zh', label: '中文' }]

interface Section { h: string, items: string[] }

export interface Strings {
  loading: string
  noWebgl: string
  ui: Record<
    'water' | 'food' | 'health' | 'pot' | 'waterTip' | 'foodTip' | 'healthTip' | 'potTip' | 'day' | 'skipTo' |
    'trees' | 'doWater' | 'feed' | 'sweep' | 'undo' | 'care' | 'stats' | 'guide' | 'photo' | 'table' | 'shelf' |
    'music' | 'fullscreen' | 'close' | 'collection' | 'onTable' | 'onShelf' | 'toTable' | 'toShelf' | 'look' | 'giveAway' |
    'sure' | 'grow' | 'style' | 'letDecide' | 'turn' | 'schedule' | 'watering' | 'feeding' | 'off' | 'whenDry' | 'every' | 'days' |
    'restInWinter' | 'waterAll' | 'feedAll' | 'sunlight' | 'time' | 'pause' | 'volume' | 'waterSound' | 'waterAnim' | 'showCan' |
    'pruneGuide' | 'pruneGuideTip' | 'tree' | 'soil' | 'driesIn' | 'year' | 'scopeTable' | 'scopeAll' | 'allGood' | 'someBad' |
    'perYear' | 'statsNote' | 'cuts' | 'tidied' | 'age' | 'never' | 'options' | 'empty', string>
  seasons: Record<Season, string>
  verdict: Record<'ok' | 'dry' | 'wet' | 'hungry' | 'rich', string>
  hint: Record<'dry' | 'wet' | 'lessLight' | 'moreLight' | 'rich' | 'hungry' | 'othersDry' | 'winter' | 'full', string>
  note: Record<'full' | 'toShelf' | 'shelfFull' | 'watered' | 'fed' | 'schedWatered' | 'schedFed' | 'tooLate', string>
  hover: Record<'cut' | 'shelf' | 'turn' | 'can' | 'piece', string>
  guideTitle: string
  guide: Section[]
  species: Record<SpeciesId, { name: string, blurb: string }>
  styles: Record<StyleId, { name: string, note: string }>
}

const en: Strings = {
  loading: 'Preparing the room…',
  noWebgl: 'This browser could not start WebGL.',
  ui: {
    water: 'Water', food: 'Food', health: 'Health', pot: 'Pot',
    waterTip: 'Soil moisture', foodTip: 'Nutrients dissolved in the soil', healthTip: 'Vigour: follows water, air at the roots, light and food', potTip: 'How much of the foliage the roots can support is in use',
    day: 'Day {n}', skipTo: 'Skip to',
    trees: 'Trees', doWater: 'Water', feed: 'Feed', sweep: 'Sweep', undo: 'Undo', care: 'Care', stats: 'Stats', guide: 'Guide', photo: 'Photo', table: 'Table', shelf: 'Shelf',
    music: 'Music', fullscreen: 'Full screen', close: 'Close',
    collection: 'Collection', onTable: 'On the table', onShelf: 'On the shelf', toTable: 'To table', toShelf: 'To shelf', look: 'Look', giveAway: 'Give away',
    sure: 'Sure?', grow: 'Grow a new tree', style: 'Style', letDecide: 'Let the tree decide', turn: 'Turn',
    schedule: 'Schedule', watering: 'Watering', feeding: 'Feeding', off: 'By hand', whenDry: 'When dry', every: 'Every', days: 'days',
    restInWinter: 'No food in winter', waterAll: 'Water all now', feedAll: 'Feed all now',
    sunlight: 'Sunlight', time: 'Time', pause: 'Pause', volume: 'Sound',
    waterSound: 'Sound of watering', waterAnim: 'Show the can and the spray', showCan: 'Leave the can on the table',
    pruneGuide: 'Pruning guide', pruneGuideTip: 'Tints growth that has run more than two leaves past the old wood: what a grower would cut back.',
    tree: 'Tree', soil: 'Soil', driesIn: 'Dries in', year: 'The year ahead',
    scopeTable: 'On the table', scopeAll: 'All trees',
    allGood: 'With this schedule every tree stays healthy all year.',
    someBad: '{n} of {m} trees run into trouble under this schedule.',
    perYear: '{w} waterings and {f} feedings a year',
    statsNote: 'Each tree is run a year ahead under the schedule above, with nothing done by hand.',
    cuts: 'cuts', tidied: 'tidied', age: '{n} d', never: 'by hand only', options: 'Options', empty: 'The table is empty. Bring a tree from the shelf.'
  },
  seasons: { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' },
  verdict: { ok: 'Healthy', dry: 'Dries out', wet: 'Too wet', hungry: 'Underfed', rich: 'Overfed' },
  hint: {
    dry: 'The soil is dry. Water the tree.',
    wet: 'The roots are short of air. Let the soil dry before watering again.',
    lessLight: 'Too much sun for a {species}. Draw the light down.',
    moreLight: 'A {species} wants more light.',
    rich: 'Too much fertiliser in the soil. Stop feeding and let watering wash it out.',
    hungry: 'The tree is hungry. Feed it.',
    othersDry: '{n} other trees are dry.',
    winter: 'Dormant for winter. Structure is easiest to see now.',
    full: 'The pot is full. Prune to make room for new growth.'
  },
  note: {
    full: 'The collection is full. Give a tree away to make room.',
    toShelf: 'The table is full, so the new tree is on the shelf.',
    shelfFull: 'The shelf is full.',
    watered: 'Watered {n} trees.', fed: 'Fed {n} trees.',
    schedWatered: 'Schedule: watered {n}.', schedFed: 'Schedule: fed {n}.',
    tooLate: 'Too late to undo: the wound has grown over.'
  },
  hover: {
    cut: 'This cut removes {pct}% of the foliage', shelf: 'Click to bring it to the table', turn: 'Drag to turn the tree', can: 'Pick up the can and hold it over a pot', piece: 'Drag it to the basket'
  },
  guideTitle: 'Tending a bonsai',
  guide: [
    {
      h: 'In this room',
      items: [
        'Point at a branch: everything that would fall glows. Click to cut.',
        'Press on a shoot and sweep across others to trim them in one pass. Only twigs are cut this way.',
        'Undo puts the last cutting back, until the tree has grown over the wound.',
        'Drag a pot to turn the tree. Drag clippings to the basket.',
        'Pick up the copper can and hold its rose over the soil to water by hand.',
        'Click a tree on the shelf to bring it to the table.'
      ]
    },
    {
      h: 'Where to cut',
      items: [
        'Let a new shoot run to five or six leaves, then cut it back to two. The pruning guide tints what has run past two.',
        'The top grows hardest. Cut the top and the tips harder than the low, inner branches, and strength moves down to them.',
        'Take out branches that grow straight up or down, that cross another, or that leave the trunk at the same height as one opposite.',
        'Cut close to a fork to remove a limb cleanly; cut further out to leave a stub that buds.',
        'Pine and juniper: always leave green on a branch. Bare conifer wood does not bud; it dies back to silver deadwood.',
        'Maple, elm and cherry bud from bare wood, so they forgive hard pruning. Winter shows their structure. Cut a cherry after it flowers.'
      ]
    },
    {
      h: 'Water',
      items: [
        'Water when the soil has paled, not by the calendar. Soak it, then let it dry to pale again.',
        'Soil that never dries leaves no air for the roots, and they rot slowly. Dry soil kills faster.',
        'Thirst follows the season: most in summer, almost none in winter. An interval that suits summer drowns a tree in winter.'
      ]
    },
    {
      h: 'Food',
      items: [
        'Food is fertiliser: cakes of pressed rapeseed meal set on the soil. Each watering carries a little nitrogen, phosphorus and potassium down to the roots.',
        'One feeding lasts about a month. Feed from spring to autumn.',
        'A dormant tree takes up nothing. What it cannot use builds up as salt and burns the roots.'
      ]
    },
    {
      h: 'Light',
      items: ['Pines and junipers want full sun. Maples scorch in it and prefer half shade. Elm and cherry sit between.']
    }
  ],
  species: {
    pine: { name: 'Japanese black pine', blurb: 'Plated bark, needles in upright tufts. Wants full sun and dries out between waterings. Will not bud from bare wood.' },
    maple: { name: 'Japanese maple', blurb: 'Smooth grey bark and fine twigs. Likes dappled light; leaves scorch in hard sun and turn red in autumn.' },
    juniper: { name: 'Shimpaku juniper', blurb: 'Stringy red bark, cloud-like pads of scale foliage, and silver deadwood where branches are stripped.' },
    sakura: { name: 'Flowering cherry', blurb: 'Glossy banded bark. Flowers on bare wood in spring, so prune after the blossom falls, not before.' },
    elm: { name: 'Chinese elm', blurb: 'Mottled, flaking bark and tiny leaves that ramify into a fine dome. Forgiving, and buds back anywhere.' }
  },
  styles: {
    chokkan: { name: 'Formal upright', note: 'A straight, tapering trunk with the apex directly over the base.' },
    moyogi: { name: 'Informal upright', note: 'The trunk moves in curves, with branches on the outside of each bend.' },
    shakan: { name: 'Slanting', note: 'The whole tree leans, as if it grew toward the light.' },
    fukinagashi: { name: 'Windswept', note: 'Trunk and branches all stream one way.' },
    hankengai: { name: 'Semi-cascade', note: 'The trunk reaches out over the rim and dips to about the level of the pot.' },
    kengai: { name: 'Cascade', note: 'The trunk falls below the base of the pot, like a tree on a cliff.' },
    bunjingi: { name: 'Literati', note: 'A tall, slender, wandering trunk with a little foliage near the top.' },
    hokidachi: { name: 'Broom', note: 'A short straight trunk that divides into a fan of fine branches.' }
  }
}

const ja: Strings = {
  loading: '部屋を整えています…',
  noWebgl: 'このブラウザでは WebGL を起動できませんでした。',
  ui: {
    water: '水', food: '肥料', health: '樹勢', pot: '鉢',
    waterTip: '用土の湿り具合', foodTip: '用土に溶けている養分', healthTip: '樹勢:水、根の空気、光、肥料で決まります', potTip: '根が支えられる葉の量のうち、いま使っている割合',
    day: '{n}日目', skipTo: '季節を進める:',
    trees: '樹', doWater: '水やり', feed: '施肥', sweep: '掃除', undo: '戻す', care: '手入れ', stats: '統計', guide: '手引き', photo: '写真', table: '卓', shelf: '棚',
    music: '音楽', fullscreen: '全画面', close: '閉じる',
    collection: '所蔵', onTable: '卓の上', onShelf: '棚の上', toTable: '卓へ', toShelf: '棚へ', look: '見る', giveAway: '手放す',
    sure: '本当に?', grow: '新しい樹を育てる', style: '樹形', letDecide: '樹にまかせる', turn: '回す',
    schedule: '予定', watering: '水やり', feeding: '施肥', off: '手で', whenDry: '乾いたら', every: '', days: '日ごと',
    restInWinter: '冬は肥料を休む', waterAll: '全部に水をやる', feedAll: '全部に施肥する',
    sunlight: '日当たり', time: '時間', pause: '停止', volume: '音量',
    waterSound: '水やりの音', waterAnim: '如雨露と水を見せる', showCan: '如雨露を卓に置く',
    pruneGuide: '剪定の目安', pruneGuideTip: '古い枝から二節より先へ伸びた新梢に色を付けます。切り戻すところです。',
    tree: '樹', soil: '用土', driesIn: '乾くまで', year: 'これからの一年',
    scopeTable: '卓の上', scopeAll: 'すべての樹',
    allGood: 'この予定なら、どの樹も一年を通して元気です。',
    someBad: 'この予定では {m} 本のうち {n} 本に問題が出ます。',
    perYear: '年に水やり {w} 回、施肥 {f} 回',
    statsNote: '上の予定だけで、手を加えずに一年先まで計算しています。',
    cuts: '回剪定', tidied: '片付け', age: '{n}日', never: '手作業のみ', options: '設定', empty: '卓は空です。棚から樹を運びましょう。'
  },
  seasons: { spring: '春', summer: '夏', autumn: '秋', winter: '冬' },
  verdict: { ok: '元気', dry: '水切れ', wet: '過湿', hungry: '肥料不足', rich: '肥料過多' },
  hint: {
    dry: '用土が乾いています。水をやりましょう。',
    wet: '根に空気が足りません。用土が乾くまで水を控えましょう。',
    lessLight: '{species}には日が強すぎます。日当たりを下げましょう。',
    moreLight: '{species}にはもっと光が要ります。',
    rich: '肥料が多すぎます。施肥をやめ、水やりで流しましょう。',
    hungry: '肥料が切れています。施肥しましょう。',
    othersDry: 'ほかに {n} 本が乾いています。',
    winter: '冬の休眠中。枝ぶりがいちばんよく見える季節です。',
    full: '鉢がいっぱいです。剪定して新芽の場所をつくりましょう。'
  },
  note: {
    full: '所蔵がいっぱいです。一本手放すと場所があきます。',
    toShelf: '卓がいっぱいなので、新しい樹は棚に置きました。',
    shelfFull: '棚がいっぱいです。',
    watered: '{n} 本に水をやりました。', fed: '{n} 本に施肥しました。',
    schedWatered: '予定:{n} 本に水やり。', schedFed: '予定:{n} 本に施肥。',
    tooLate: 'もう戻せません。切り口から芽が動いています。'
  },
  hover: {
    cut: 'ここで切ると葉の {pct}% が落ちます', shelf: 'クリックで卓へ運びます', turn: 'ドラッグで樹を回します', can: '如雨露を持って鉢の上へ', piece: 'かごまでドラッグ'
  },
  guideTitle: '盆栽の手入れ',
  guide: [
    {
      h: 'この部屋で',
      items: [
        '枝に合わせると、落ちる部分が光ります。クリックで切ります。',
        '新梢を押さえたままなぞると、まとめて刈り込めます。切れるのは小枝だけです。',
        '「戻す」で最後の切り枝を元に戻せます。切り口が動き出すまでです。',
        '鉢をドラッグすると樹が回ります。切り枝はかごへ。',
        '銅の如雨露を持ち、蓮口を用土の上にかざすと手で水やりができます。',
        '棚の樹をクリックすると卓へ運びます。'
      ]
    },
    {
      h: 'どこを切るか',
      items: [
        '新梢は五、六枚まで伸ばしてから二枚に切り戻します。目安を入れると、二節を越えた部分に色が付きます。',
        '樹は頂部がいちばん強く伸びます。頂部と枝先を強く、下枝と懐を弱く切ると、力が下へ回ります。',
        '立ち枝、下がり枝、交差枝、同じ高さで向かい合う閂枝は抜きます。',
        '分かれ目の際で切れば枝ごと抜けます。少し先で切れば、残した所から芽が出ます。',
        '松と真柏は、枝に必ず葉を残します。針葉樹は葉のない枝から芽を吹かず、枯れて白い舎利になります。',
        'もみじ、楡、桜は古い枝からも芽を吹くので、強い剪定に耐えます。枝ぶりは冬に見えます。桜は花のあとに切ります。'
      ]
    },
    {
      h: '水',
      items: [
        '暦ではなく、用土が白く乾いたら水をやります。たっぷりやって、また乾くまで待ちます。',
        '乾く間のない用土は根に空気がなく、ゆっくり根腐れします。水切れはもっと早く樹を傷めます。',
        '水の要り方は季節で変わります。夏がいちばん多く、冬はわずかです。夏に合う間隔は、冬には多すぎます。'
      ]
    },
    {
      h: '肥料',
      items: [
        '肥料は油かすの玉肥です。用土の上に置くと、水やりのたびに窒素・リン酸・カリが少しずつ根へ届きます。',
        '一度の施肥はおよそひと月もちます。春から秋に与えます。',
        '休眠中の樹は肥料を吸いません。残った分は塩類としてたまり、根を傷めます。'
      ]
    },
    {
      h: '光',
      items: ['松と真柏は一日中の日なたを好みます。もみじは葉焼けするので半日陰に。楡と桜はその中間です。']
    }
  ],
  species: {
    pine: { name: '黒松', blurb: '亀甲に割れる樹皮と、立ち上がる針葉。日なたを好み、乾かし気味に育てます。葉のない枝からは芽を吹きません。' },
    maple: { name: 'いろはもみじ', blurb: 'なめらかな灰色の肌と細かい小枝。木漏れ日を好み、強い日で葉が焼けます。秋に紅葉します。' },
    juniper: { name: '真柏', blurb: '赤く繊維状の樹皮、雲のような葉の棚、そして枝を剥いだ白い舎利。' },
    sakura: { name: '桜', blurb: '艶のある横縞の樹皮。春、葉より先に花が咲きます。剪定は花のあとに。' },
    elm: { name: '楡欅', blurb: 'まだらに剥がれる樹皮と、細かく分かれる小さな葉。丈夫で、どこからでも芽を吹きます。' }
  },
  styles: {
    chokkan: { name: '直幹', note: 'まっすぐに立ち、上へ細くなる幹。頭が根元の真上にあります。' },
    moyogi: { name: '模様木', note: '幹が曲を描き、曲がりの外側から枝が出ます。' },
    shakan: { name: '斜幹', note: '光を求めて伸びたように、樹全体が傾きます。' },
    fukinagashi: { name: '吹き流し', note: '幹も枝も、風下へ一方向に流れます。' },
    hankengai: { name: '半懸崖', note: '幹が鉢の縁を越え、鉢の高さあたりまで下がります。' },
    kengai: { name: '懸崖', note: '崖に生える樹のように、幹が鉢底より下まで落ちます。' },
    bunjingi: { name: '文人木', note: '細く高い幹がゆらぎ、葉は上のほうにわずかだけ。' },
    hokidachi: { name: '箒立ち', note: '短くまっすぐな幹から、細い枝が扇のように分かれます。' }
  }
}

const zh: Strings = {
  loading: '正在布置房间…',
  noWebgl: '此浏览器无法启动 WebGL。',
  ui: {
    water: '水分', food: '肥料', health: '树势', pot: '盆',
    waterTip: '盆土的湿度', foodTip: '溶在盆土里的养分', healthTip: '树势:取决于水、根部的空气、光照和肥料', potTip: '根系能养活的叶量中,已经用掉的比例',
    day: '第 {n} 天', skipTo: '跳到',
    trees: '树', doWater: '浇水', feed: '施肥', sweep: '清扫', undo: '撤销', care: '养护', stats: '统计', guide: '指南', photo: '拍照', table: '桌面', shelf: '架子',
    music: '音乐', fullscreen: '全屏', close: '关闭',
    collection: '收藏', onTable: '桌上', onShelf: '架上', toTable: '搬到桌上', toShelf: '放回架上', look: '查看', giveAway: '送人',
    sure: '确定?', grow: '培育一棵新树', style: '树形', letDecide: '让树自己决定', turn: '转动',
    schedule: '日程', watering: '浇水', feeding: '施肥', off: '手动', whenDry: '干了再浇', every: '每', days: '天',
    restInWinter: '冬季停肥', waterAll: '现在全部浇水', feedAll: '现在全部施肥',
    sunlight: '日照', time: '时间', pause: '暂停', volume: '音量',
    waterSound: '浇水的声音', waterAnim: '显示水壶和水花', showCan: '把水壶留在桌上',
    pruneGuide: '修剪提示', pruneGuideTip: '给长出老枝两节以外的新梢上色:这些就是该剪回的部分。',
    tree: '树', soil: '盆土', driesIn: '多久变干', year: '未来一年',
    scopeTable: '桌上的树', scopeAll: '全部的树',
    allGood: '按这个日程,每棵树全年都健康。',
    someBad: '按这个日程,{m} 棵树中有 {n} 棵会出问题。',
    perYear: '每年浇水 {w} 次,施肥 {f} 次',
    statsNote: '只按上面的日程、不做任何手动养护,把每棵树往后推算一年。',
    cuts: '次修剪', tidied: '已清理', age: '{n} 天', never: '仅手动', options: '选项', empty: '桌上是空的。从架上搬一棵树过来。'
  },
  seasons: { spring: '春', summer: '夏', autumn: '秋', winter: '冬' },
  verdict: { ok: '健康', dry: '缺水', wet: '过湿', hungry: '缺肥', rich: '肥过多' },
  hint: {
    dry: '盆土干了,该浇水了。',
    wet: '根部缺少空气。等盆土干了再浇水。',
    lessLight: '对{species}来说日照太强,把光调暗些。',
    moreLight: '{species}需要更多光照。',
    rich: '土里肥料太多。停止施肥,让浇水把它冲走。',
    hungry: '树缺肥了,该施肥了。',
    othersDry: '还有 {n} 棵树干了。',
    winter: '冬季休眠。现在最容易看清枝干的结构。',
    full: '盆已经满了。修剪一下,给新芽腾出地方。'
  },
  note: {
    full: '收藏已满。送走一棵才有位置。',
    toShelf: '桌上满了,新树放在了架子上。',
    shelfFull: '架子满了。',
    watered: '已给 {n} 棵树浇水。', fed: '已给 {n} 棵树施肥。',
    schedWatered: '日程:浇水 {n} 棵。', schedFed: '日程:施肥 {n} 棵。',
    tooLate: '来不及撤销了:伤口已经萌芽。'
  },
  hover: {
    cut: '这一剪会去掉 {pct}% 的叶子', shelf: '点击搬到桌上', turn: '拖动来转动树', can: '拿起水壶,举到盆的上方', piece: '拖到篮子里'
  },
  guideTitle: '盆景的养护',
  guide: [
    {
      h: '在这个房间里',
      items: [
        '指向一根枝条,会掉下来的部分就会发亮。点击剪下。',
        '按住一根新梢再划过其他新梢,可以一次剪齐。这样只会剪到细枝。',
        '“撤销”能把最后剪下的枝接回去,直到伤口开始生长为止。',
        '拖动花盆可以转动树。把剪下的枝叶拖进篮子。',
        '拿起铜水壶,把莲蓬头举在盆土上方,就能亲手浇水。',
        '点击架上的树,把它搬到桌上。'
      ]
    },
    {
      h: '剪在哪里',
      items: [
        '让新梢长到五六片叶,再剪回到两片。打开修剪提示,超过两节的部分会上色。',
        '树的顶部长得最旺。顶部和枝梢重剪,下部和内膛轻剪,力量就会往下走。',
        '直立枝、下垂枝、交叉枝,以及在同一高度相对而生的闩枝,都应剪除。',
        '贴着分叉剪,整根枝干净地去掉;剪得靠外一些,留下的短桩会萌芽。',
        '松和真柏:枝上一定要留绿叶。针叶树的光枝不会发芽,只会枯成银白的舍利。',
        '槭树、榆树和樱花能从老枝发芽,经得起重剪。冬天最能看清骨架。樱花要在花后修剪。'
      ]
    },
    {
      h: '水',
      items: [
        '不要按日历浇水,要等盆土发白变干。浇就浇透,然后等它再干。',
        '总不见干的土里没有空气,根会慢慢腐烂。缺水则伤得更快。',
        '需水量随季节变化:夏天最多,冬天极少。适合夏天的间隔,到冬天就会把树淹坏。'
      ]
    },
    {
      h: '肥料',
      items: [
        '肥料是菜籽饼压成的玉肥,放在盆土表面。每次浇水,都会把一点氮、磷、钾带到根部。',
        '一次施肥大约管一个月。春天到秋天施肥。',
        '休眠的树不吸收养分。用不掉的肥料会积成盐分,烧伤根系。'
      ]
    },
    {
      h: '光',
      items: ['松和真柏喜欢全日照。槭树怕晒,适合半阴。榆树和樱花介于两者之间。']
    }
  ],
  species: {
    pine: { name: '日本黑松', blurb: '龟裂的树皮,挺立的针叶。喜欢全日照,两次浇水之间要让土干一干。光枝不会发芽。' },
    maple: { name: '鸡爪槭', blurb: '光滑的灰色树皮,细密的小枝。喜欢散射光,烈日下叶子会焦,秋天变红。' },
    juniper: { name: '真柏', blurb: '红褐色的纤维状树皮,云片一样的鳞叶,还有剥去树皮后银白的舍利干。' },
    sakura: { name: '樱花', blurb: '有光泽的横纹树皮。春天先花后叶,所以要在花落之后修剪。' },
    elm: { name: '榔榆', blurb: '斑驳剥落的树皮,细小的叶子能分枝成细密的圆冠。皮实,哪里都能发芽。' }
  },
  styles: {
    chokkan: { name: '直干式', note: '树干笔直,向上渐细,树顶正对根基。' },
    moyogi: { name: '曲干式', note: '树干蜿蜒而上,枝条长在每个弯的外侧。' },
    shakan: { name: '斜干式', note: '整棵树倾向一边,像是朝着光生长。' },
    fukinagashi: { name: '风吹式', note: '树干和枝条都向同一个方向飘去。' },
    hankengai: { name: '半悬崖式', note: '树干探出盆沿,垂到与盆大致相平的高度。' },
    kengai: { name: '悬崖式', note: '树干垂到盆底以下,像长在崖壁上的树。' },
    bunjingi: { name: '文人木', note: '细高而曲折的树干,只在顶部留少许枝叶。' },
    hokidachi: { name: '帚立式', note: '短而直的树干,向上分出扇形的细枝。' }
  }
}

export const STRINGS: Record<Lang, Strings> = { en, ja, zh }

/** Fill `{name}` slots in a string. */
export function fill (s: string, args?: Record<string, string | number>): string {
  return args ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(args[k] ?? '')) : s
}
