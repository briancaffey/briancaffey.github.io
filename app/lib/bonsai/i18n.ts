// Everything the simulator says, in English, Japanese and Chinese. The
// widget has its own language switch, separate from the site's.

export type Lang = 'en' | 'ja' | 'zh'
export const LANGS: Array<{ id: Lang, label: string }> = [{ id: 'en', label: 'EN' }, { id: 'ja', label: '日本語' }, { id: 'zh', label: '中文' }]

const en = {
  loading: 'Preparing the room…',
  noWebgl: 'This browser could not start WebGL.',
  ui: {
    water: 'Water', food: 'Food', health: 'Health', pot: 'Pot',
    waterTip: 'Soil moisture', foodTip: 'Nutrients dissolved in the soil', healthTip: 'Vigour: follows water, air at the roots, light and food', potTip: 'How much of the foliage the roots can support is in use',
    day: 'Day {n}', skipTo: 'Skip to',
    trees: 'Trees', doWater: 'Water', feed: 'Feed', sweep: 'Sweep', undo: 'Undo', care: 'Care', stats: 'Stats', guide: 'Guide', photos: 'Photos', photo: 'Take a photograph',
    table: 'Table', shelf: 'Shelf', garden: 'Garden', branchView: 'Branch view', roots: 'Roots',
    music: 'Music', fullscreen: 'Full screen', close: 'Close',
    collection: 'Collection', onTable: 'On the table', onShelf: 'On the shelf', toTable: 'To table', toShelf: 'To shelf', look: 'Look at it', giveAway: 'Give away',
    sure: 'Sure?', grow: 'Grow a new tree', growThis: 'Grow this tree', another: 'Another', style: 'Style', letDecide: 'Let the tree decide', turn: 'Turn', moveLeft: 'Move left', moveRight: 'Move right', details: 'About this tree',
    schedule: 'Schedule', watering: 'Watering', feeding: 'Feeding', off: 'By hand', whenDry: 'When dry', every: 'Every', days: 'days',
    restInWinter: 'No food in winter', waterAll: 'Water all now', feedAll: 'Feed all now',
    sunlight: 'Sunlight', time: 'Time', pause: 'Pause', volume: 'Sound',
    waterSound: 'Sound of watering', waterAnim: 'Show the can and the spray', showCan: 'Leave the can on the table', showKeys: 'Show the keys on the buttons',
    tableWood: 'Table',
    pruneGuide: 'Pruning guide', pruneGuideTip: 'Tints growth that has run more than two leaves past the old wood: what a grower would cut back.',
    soil: 'Soil', driesIn: 'dries in {n} d', year: 'The year ahead',
    scopeTable: 'On the table', scopeAll: 'All trees',
    allGood: 'With this schedule every tree stays healthy all year.',
    someBad: '{n} of {m} trees run into trouble under this schedule.',
    perYear: '{w} waterings · {f} feedings a year',
    statsNote: 'Each tree is run a year ahead under the schedule, with nothing done by hand.',
    cuts: 'cuts', tidied: 'tidied', age: '{n} d', never: 'by hand only', options: 'Options', empty: 'The table is empty. Bring a tree from the shelf.',
    feedTitle: 'Today', noEvents: 'Nothing yet. Point at a branch.',
    height: 'Height', spread: 'Spread', trunk: 'Trunk', shoots: 'Growing tips', leaves: 'Leaf clusters', deadwood: 'Deadwood', newGrowth: 'Overlong shoots', potShape: 'Pot', balance: 'Balance', seed: 'Seed', weeds: 'Weeds',
    stable: 'steady', leaning: 'leaning', wiredIn: 'wired in', cm: '{n} cm',
    seeRoots: 'See the roots', hideRoots: 'Hide the roots',
    photoBook: 'Photo book', noPhotos: 'No photographs yet. Press the camera.', hang: 'Hang on the wall', takeDown: 'Take down', download: 'Save', remove: 'Delete', hung: 'On the wall',
    saved: 'Saved in this browser', savedKept: 'Saved in this browser, and kept',
    keys: 'Keys', version: 'Version {v}',
    snap: 'Snap to base', snapOff: 'Off', snapSmall: 'Close', snapWide: 'Wide',
    wholeTree: 'Whole tree', branchPick: 'Click a branch to zoom in on it.', branchCut: 'Click to cut here.', atBase: 'at the base of the branch', thick: '{n} mm thick', falls: '{pct}% of the foliage', tooThick: 'too thick for this tool',
    walk: 'Walk', walkTip: 'Walk around the room and the garden', walkHelp: 'W A S D or the arrows to walk · drag to look · V to return', walkTouch: 'Hold the pad to walk · drag to look', ask: 'What is this?', askTip: 'Then click anything to read about it (or right-click it)', askOn: 'Click anything to read about it.', tools: 'Tools', meters: 'Tree',
    notes: 'Notes on this tree', zen: 'Zen', zenTip: 'Hide everything and just look (H)', zenBack: 'Show the interface', zenHint: 'Move to the edge of the screen, or press Esc, to bring the interface back.',
    tour: 'Take the tour', tourNext: 'Next', tourBack: 'Back', tourSkip: 'End the tour', tourBegin: 'Begin', tourYes: 'Show me around', tourNo: 'I will find my own way', tourAgain: 'You can take it again from the Guide.',
    code: 'Code', copy: 'Copy', copied: 'Copied', fromCode: 'Grow from a code', codeHint: 'e.g. pine-moyogi-vq7', codeTip: 'A code always grows the same tree. It describes the tree as first grown, not what has been done to it since.', badCode: 'That is not a tree code.',
    startOver: 'Start the garden afresh', startOverSure: 'Give every tree away and start again?', startOverTip: 'Replaces the whole collection with the nine trees the garden begins with.'
  },
  keys: [
    ['1 – 9', 'Look at a tree'], ['A  S  D', 'Table, shelf, garden'], ['Q W E R T Y', 'Shears, cutter, saw, tweezers, wire, knife'],
    ['V', 'Walk around'], ['Right click', 'What is this?'], ['H', 'Zen: hide the interface'],
    ['B', 'Branch view'], ['X', 'Roots'], ['Space', 'Pause'], ['Z', 'Undo'], ['P', 'Photograph'], ['F', 'Full screen'],
    ['[  ]', 'Move the tree along the table'], [',  .', 'Turn the tree'], ['Arrows', 'Slide the view'], ['Right drag', 'Slide the view']
  ],
  seasons: { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' },
  verdict: { ok: 'Healthy', dry: 'Dries out', wet: 'Too wet', hungry: 'Underfed', rich: 'Overfed' },
  tools: {
    shears: { name: 'Shears', use: 'Trimming shears: shoots and twigs. Press and sweep to trim several.' },
    cutter: { name: 'Branch cutter', use: 'Concave cutter: branches up to a finger thick, taken off flush at the fork.' },
    saw: { name: 'Saw', use: 'Pull saw: anything thicker. Hold on the branch and stroke back and forth.' },
    tweezers: { name: 'Tweezers', use: 'Tweezers: pinch soft shoots, pull weeds, set stones on the soil or lift them.' },
    wire: { name: 'Wire', use: 'Wire: drag a branch to wire it and bend it; click a wired branch to take the wire off. Click a pot to wire the tree in.' },
    knife: { name: 'Jin knife', use: 'Jin knife: click a branch to strip its bark and leave it as bleached deadwood.' }
  },
  woods: { walnut: 'Walnut', keyaki: 'Zelkova', cedar: 'Cedar', ebony: 'Ebony' },
  shapes: { round: 'Round', oval: 'Oval', rect: 'Rectangle', square: 'Square', hex: 'Hexagon', drum: 'Drum' },
  hint: {
    dry: 'The soil is dry. Water the tree.',
    wet: 'The roots are short of air. Let the soil dry before watering again.',
    lessLight: 'Too much sun for this tree. Draw the light down.',
    moreLight: 'This tree wants more light.',
    rich: 'Too much fertiliser in the soil. Stop feeding and let watering wash it out.',
    hungry: 'The tree is hungry. Feed it.',
    othersDry: '{n} other trees are dry.',
    loose: 'The tree is leaning in its pot. Wire it in, or prune the heavy side.',
    weeds: 'Weeds are coming up. Pull them with the tweezers.',
    winter: 'Dormant for winter. Structure is easiest to see now.',
    full: 'The pot is full. Prune to make room for new growth.'
  },
  event: {
    full: 'The collection is full. Give a tree away to make room.',
    grew: 'New in the collection: {species}.',
    toShelf: 'The table is full. On the shelf: {species}.',
    gave: 'Given away: {species}.',
    toTable: 'Brought to the table: {species}.',
    toShelfMove: 'Back on the shelf: {species}.',
    shelfFull: 'The shelf is full.',
    wateredOne: 'Watered: {species}.', watered: 'Watered {n} trees.',
    fedOne: 'Fed: {species}.', fed: 'Fed {n} trees.',
    schedWatered: 'Schedule: watered {n}.', schedFed: 'Schedule: fed {n}.',
    swept: 'Swept up {n} clippings.',
    undone: 'The cutting is back on the tree.',
    tooLate: 'Too late to undo: the wound has grown over.',
    season: '{season} begins.',
    photo: 'Photograph added to the book.', photoFailed: 'The photograph could not be saved.',
    sawMore: 'The saw is not through yet. Keep stroking.',
    sawHow: 'Hold on the branch and stroke back and forth to saw.',
    needSaw: 'Too thick to cut. Take the saw.',
    needCutter: 'Too thick for this. Take the branch cutter or the saw.',
    wired: 'Wired into its pot: {species}.', unwired: 'The wires are cut.',
    weeded: 'A weed pulled.',
    stonesFull: 'No room for another stone.',
    bent: 'Wired and bent by {deg}°.', wireOff: 'The wire is off. The branch keeps its shape.', wireHow: 'Press on a branch and drag to bend it.',
    jin: 'Bark stripped: a jin on the {species}.', jinNo: 'Too thick to strip. Jin is made from branches, not the trunk.'
  },
  hover: {
    cut: 'This cut removes {pct}% of the foliage',
    cutNo: 'Too thick for this tool',
    saw: 'Sawing: {pct}%',
    look: 'Click to look at this tree', shelf: 'Click to bring it to the table', turn: 'Click to look at this tree, drag to turn it', can: 'Pick up the can and hold it over a pot', piece: 'Drag it to the basket',
    soil: 'Click to set a stone here', stone: 'Click to lift the stone', weed: 'Click to pull the weed', wire: 'Click to wire the tree in, or cut the wires', tool: 'Pick up: {tool}',
    book: 'Open the book', bend: 'Drag to wire and bend this branch · click a wired branch to take the wire off', jin: 'Click to strip the bark ({pct}% of the foliage goes)'
  },
  tour: [
    { t: 'A room for bonsai', b: 'This is a quiet room with nine small trees in it. Would you like to be shown around? It takes about two minutes, and you can stop whenever you like.' },
    { t: 'The room', b: 'A washitsu: tatami underfoot, paper screens, and an alcove whose scroll reads "one time, one meeting". Drag to look around. Scroll, or pinch, to lean in.' },
    { t: 'The garden', b: 'Through the open screens: raked gravel, a stone lantern, moss, and bamboo behind the wall. The light moves with the hour, and the garden changes with the season.' },
    { t: 'The shelf', b: 'Six trees rest here between showings. Click one and it is carried to the table. The table holds three at a time.' },
    { t: 'Your trees', b: 'In front of you: {species}. Click any tree, its pot or its stand to turn to it. Click its name, top left, to read how it is doing: water, food, health, and what it needs.' },
    { t: 'The tools', b: 'Six tools lie in the roll. Click one there, or on the bar. Shears take shoots and twigs. The branch cutter takes branches. The saw takes anything thicker: hold on the branch and stroke.' },
    { t: 'The fine work', b: 'Tweezers pull weeds and set stones on the soil. Wire bends a branch: press on it and drag. The knife strips a branch to silver deadwood, the mark of an old tree.' },
    { t: 'Make a cut', b: 'Point at a branch. A ring shows where the cut will fall, and a line tells you how much foliage goes with it. Click to cut. If you regret it, Undo puts the branch back.' },
    { t: 'Water and food', b: 'The trees are watered and fed for you when they need it. You can also do it by hand here, or pick up the copper can and hold it over a pot. Sweep puts the clippings in the basket.' },
    { t: 'Everything else', b: 'Trees: grow new ones and move them about. Care: the schedule, the sun, the speed of time. Stats: the year ahead. Photos: your album. Guide: how bonsai are really kept.' },
    { t: 'Walk, and ask', b: 'The walking figure stands you up, to stroll the room and out into the garden. And anything can be asked about: right-click it, or press ? and then click it.' },
    { t: 'Zen', b: 'When you only want to look, this hides everything on the screen. Move to the edge of the screen, or press Esc, and it all comes back.' },
    { t: 'That is all', b: 'There is no score and nothing to win. Trees grow slowly. Cut a little, then look for a while.' }
  ],
  guideTitle: 'Tending a bonsai',
  guide: [
    {
      h: 'In this room',
      items: [
        'Point at a branch: everything that would fall glows. Click to cut.',
        'Each tool has its limit. Shears take twigs, the branch cutter takes branches, the saw takes anything: hold on the wood and stroke back and forth.',
        'The branch view is a diagram of the tree: every limb drawn straight, every side branch laid flat beside it. Click a branch to zoom in, then click where to cut. Near a fork the cut snaps to the base of the branch.',
        'Undo puts the last cutting back, until the tree has grown over the wound.',
        'Click a tree, its pot, its soil or its stand to turn the camera to it; drag the pot to turn the tree. Drag clippings to the basket.',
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
        'Pine, juniper and cedar: always leave green on a branch. Bare conifer wood does not bud; it dies back to silver deadwood.',
        'Maple, elm and cherry bud from bare wood, so they forgive hard pruning. Winter shows their structure. Cut a flowering tree after it flowers.'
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
      h: 'Pot and roots',
      items: [
        'A tree whose weight hangs far out over the rim is wired into its pot, or it works loose and leans.',
        'Roots that reach the wall turn and run round it. When they have lapped the pot the tree stops growing: that is the plateau.',
        'Weeds take water and food. Pull them while they are small.'
      ]
    },
    {
      h: 'Light',
      items: ['Pines, junipers and cedars want full sun. Maples and azaleas scorch in it and prefer half shade. A banyan is content indoors.']
    }
  ],
  species: {
    pine: { name: 'Japanese black pine', blurb: 'Plated bark, needles in upright tufts. Wants full sun and dries out between waterings. Will not bud from bare wood.' },
    maple: { name: 'Japanese maple', blurb: 'Smooth grey bark and fine twigs. Likes dappled light; leaves scorch in hard sun and turn red in autumn.' },
    juniper: { name: 'Shimpaku juniper', blurb: 'Stringy red bark, cloud-like pads of scale foliage, and silver deadwood where branches are stripped.' },
    sakura: { name: 'Flowering cherry', blurb: 'Glossy banded bark. Flowers on bare wood in spring, so prune after the blossom falls, not before.' },
    elm: { name: 'Chinese elm', blurb: 'Mottled, flaking bark and tiny leaves that ramify into a fine dome. Forgiving, and buds back anywhere.' },
    willow: { name: 'Weeping willow', blurb: 'Long shoots that hang like rain. Grows fast, drinks a great deal, and is cut back hard every winter.' },
    ginkgo: { name: 'Ginkgo', blurb: 'Fan-shaped leaves on stubby spurs, and branches that reach up like a flame. Turns pure gold for a week in autumn.' },
    azalea: { name: 'Satsuki azalea', blurb: 'Small evergreen leaves, and in late spring so many flowers that the leaves disappear. Grows strongest low down, the opposite of most trees.' },
    wisteria: { name: 'Japanese wisteria', blurb: 'A twisting vine trained as a tree, grown for one fortnight in spring when the flowers hang in long purple chains.' },
    cedar: { name: 'Japanese cedar', blurb: 'A straight trunk and tier on tier of short branches: the tree of temple avenues. Bronzes in the cold and greens again in spring.' },
    ficus: { name: 'Chinese banyan', blurb: 'Glossy leaves and a fat, pale trunk that swells at the base. Tropical, evergreen, and happy indoors in less light than the others.' },
    crabapple: { name: 'Hall crabapple', blurb: 'White blossom in spring and, if the flowers are left alone, small red apples that hang on into autumn.' }
  },
  styles: {
    chokkan: { name: 'Formal upright', note: 'A straight, tapering trunk with the apex directly over the base.' },
    moyogi: { name: 'Informal upright', note: 'The trunk moves in curves, with branches on the outside of each bend.' },
    shakan: { name: 'Slanting', note: 'The whole tree leans, as if it grew toward the light.' },
    fukinagashi: { name: 'Windswept', note: 'Trunk and branches all stream one way.' },
    hankengai: { name: 'Semi-cascade', note: 'The trunk reaches out over the rim and dips to about the level of the pot.' },
    kengai: { name: 'Cascade', note: 'The trunk falls below the base of the pot, like a tree on a cliff.' },
    bunjingi: { name: 'Literati', note: 'A tall, slender, wandering trunk with a little foliage near the top.' },
    hokidachi: { name: 'Broom', note: 'A short straight trunk that divides into a fan of fine branches.' },
    sokan: { name: 'Twin trunk', note: 'Two trunks from one root, one clearly the elder.' },
    kabudachi: { name: 'Clump', note: 'Several trunks rising from a single base, like a tree cut down and regrown.' },
    yoseue: { name: 'Forest', note: 'Many trees in one tray, the tallest off-centre, read as a grove seen from far away.' },
    shidare: { name: 'Weeping', note: 'Branches rise a little and then fall, and the shoots hang straight down.' },
    ishizuki: { name: 'Root over rock', note: 'The tree clings to a stone and its roots run down the face of it to reach the soil.' }
  }
}

export type Strings = typeof en

const ja: Strings = {
  loading: '部屋を整えています…',
  noWebgl: 'このブラウザでは WebGL を起動できませんでした。',
  ui: {
    water: '水', food: '肥料', health: '樹勢', pot: '鉢',
    waterTip: '用土の湿り具合', foodTip: '用土に溶けている養分', healthTip: '樹勢:水、根の空気、光、肥料で決まります', potTip: '根が支えられる葉の量のうち、いま使っている割合',
    day: '{n}日目', skipTo: '季節を進める:',
    trees: '樹', doWater: '水やり', feed: '施肥', sweep: '掃除', undo: '戻す', care: '手入れ', stats: '統計', guide: '手引き', photos: '写真帖', photo: '写真を撮る',
    table: '卓', shelf: '棚', garden: '庭', branchView: '枝ぶり図', roots: '根',
    music: '音楽', fullscreen: '全画面', close: '閉じる',
    collection: '所蔵', onTable: '卓の上', onShelf: '棚の上', toTable: '卓へ', toShelf: '棚へ', look: '見る', giveAway: '手放す',
    sure: '本当に?', grow: '新しい樹を育てる', growThis: 'この樹を育てる', another: '別の樹', style: '樹形', letDecide: '樹にまかせる', turn: '回す', moveLeft: '左へ', moveRight: '右へ', details: 'この樹について',
    schedule: '予定', watering: '水やり', feeding: '施肥', off: '手で', whenDry: '乾いたら', every: '', days: '日ごと',
    restInWinter: '冬は肥料を休む', waterAll: '全部に水をやる', feedAll: '全部に施肥する',
    sunlight: '日当たり', time: '時間', pause: '停止', volume: '音量',
    waterSound: '水やりの音', waterAnim: '如雨露と水を見せる', showCan: '如雨露を卓に置く', showKeys: 'ボタンにキーを表示する',
    tableWood: '卓の材',
    pruneGuide: '剪定の目安', pruneGuideTip: '古い枝から二節より先へ伸びた新梢に色を付けます。切り戻すところです。',
    soil: '用土', driesIn: 'あと{n}日で乾く', year: 'これからの一年',
    scopeTable: '卓の上', scopeAll: 'すべての樹',
    allGood: 'この予定なら、どの樹も一年を通して元気です。',
    someBad: 'この予定では {m} 本のうち {n} 本に問題が出ます。',
    perYear: '年に水やり {w} 回・施肥 {f} 回',
    statsNote: '予定だけで、手を加えずに一年先まで計算しています。',
    cuts: '回剪定', tidied: '片付け', age: '{n}日', never: '手作業のみ', options: '設定', empty: '卓は空です。棚から樹を運びましょう。',
    feedTitle: '今日', noEvents: 'まだ何もありません。枝に合わせてみましょう。',
    height: '樹高', spread: '枝張り', trunk: '幹の太さ', shoots: '伸びている芽', leaves: '葉の房', deadwood: '舎利・神', newGrowth: '徒長枝', potShape: '鉢', balance: '据わり', seed: '種', weeds: '雑草',
    stable: '安定', leaning: '傾いている', wiredIn: '針金で固定', cm: '{n} cm',
    seeRoots: '根を見る', hideRoots: '根を隠す',
    photoBook: '写真帖', noPhotos: 'まだ写真がありません。カメラを押してください。', hang: '壁に掛ける', takeDown: '外す', download: '保存', remove: '削除', hung: '壁に掛けてあります',
    saved: 'このブラウザに保存', savedKept: 'このブラウザに保存(保護あり)',
    keys: 'キー', version: '第 {v} 版',
    snap: '付け根に吸着', snapOff: 'なし', snapSmall: '近いとき', snapWide: '広め',
    wholeTree: '樹全体', branchPick: '枝をクリックすると拡大します。', branchCut: 'クリックでここを切ります。', atBase: '枝の付け根', thick: '太さ {n} mm', falls: '葉の {pct}%', tooThick: 'この道具には太すぎます',
    walk: '歩く', walkTip: '部屋と庭を歩いて回る', walkHelp: 'W A S D か矢印で歩く・ドラッグで見回す・V で戻る', walkTouch: 'パッドを押して歩く・ドラッグで見回す', ask: 'これは何?', askTip: '続けて物をクリックすると説明が出ます(右クリックでも)', askOn: '知りたい物をクリックしてください。', tools: '道具', meters: '樹',
    notes: 'この樹の覚え書き', zen: '禅', zenTip: '表示をすべて隠して、ただ眺める(H)', zenBack: '表示を戻す', zenHint: '画面の端にポインターを寄せるか、Esc を押すと表示が戻ります。',
    tour: '案内を見る', tourNext: '次へ', tourBack: '戻る', tourSkip: '案内を終える', tourBegin: '始める', tourYes: '案内してください', tourNo: '自分で歩いてみます', tourAgain: '案内は「手引き」からいつでも見られます。',
    code: '符号', copy: '写す', copied: '写しました', fromCode: '符号から育てる', codeHint: '例:pine-moyogi-vq7', codeTip: '同じ符号からは、いつも同じ樹が育ちます。符号が表すのは育てた時の姿で、その後の手入れは含みません。', badCode: '樹の符号ではありません。',
    startOver: '庭を最初からやり直す', startOverSure: 'すべての樹を手放して、やり直しますか?', startOverTip: '所蔵をすべて、庭の最初の九本に入れ替えます。'
  },
  keys: [
    ['1 – 9', '樹を見る'], ['A  S  D', '卓・棚・庭'], ['Q W E R T Y', '鋏・又枝切り・鋸・ピンセット・針金・神刀'],
    ['V', '歩いて回る'], ['右クリック', 'これは何?'], ['H', '禅:表示を隠す'],
    ['B', '枝ぶり図'], ['X', '根'], ['Space', '停止'], ['Z', '戻す'], ['P', '写真'], ['F', '全画面'],
    ['[  ]', '卓の上で樹を動かす'], [',  .', '樹を回す'], ['矢印', '視点をずらす'], ['右ドラッグ', '視点をずらす']
  ],
  seasons: { spring: '春', summer: '夏', autumn: '秋', winter: '冬' },
  verdict: { ok: '元気', dry: '水切れ', wet: '過湿', hungry: '肥料不足', rich: '肥料過多' },
  tools: {
    shears: { name: '剪定鋏', use: '剪定鋏:新梢と小枝に。押さえたままなぞると続けて刈れます。' },
    cutter: { name: '又枝切り', use: '又枝切り:指ほどの枝まで。分かれ目で平らに切り取ります。' },
    saw: { name: '鋸', use: '鋸:もっと太い枝に。枝を押さえて前後に引きます。' },
    tweezers: { name: 'ピンセット', use: 'ピンセット:柔らかい芽を摘み、雑草を抜き、石を置いたり外したりします。' },
    wire: { name: '針金', use: '針金:枝をドラッグすると針金を掛けて曲げます。針金の掛かった枝をクリックすると外します。鉢をクリックすると樹を固定します。' },
    knife: { name: '神刀', use: '神刀:枝をクリックすると皮を剥ぎ、白い枯れ枝「神」にします。' }
  },
  woods: { walnut: '胡桃', keyaki: '欅', cedar: '杉', ebony: '黒檀' },
  shapes: { round: '丸', oval: '楕円', rect: '長方', square: '正方', hex: '六角', drum: '太鼓胴' },
  hint: {
    dry: '用土が乾いています。水をやりましょう。',
    wet: '根に空気が足りません。用土が乾くまで水を控えましょう。',
    lessLight: '{species}には日が強すぎます。日当たりを下げましょう。',
    moreLight: '{species}にはもっと光が要ります。',
    rich: '肥料が多すぎます。施肥をやめ、水やりで流しましょう。',
    hungry: '肥料が切れています。施肥しましょう。',
    othersDry: 'ほかに {n} 本が乾いています。',
    loose: '樹が鉢の中で傾いています。針金で固定するか、重い側を剪定しましょう。',
    weeds: '雑草が出ています。ピンセットで抜きましょう。',
    winter: '冬の休眠中。枝ぶりがいちばんよく見える季節です。',
    full: '鉢がいっぱいです。剪定して新芽の場所をつくりましょう。'
  },
  event: {
    full: '所蔵がいっぱいです。一本手放すと場所があきます。',
    grew: '新しい{species}が加わりました。',
    toShelf: '卓がいっぱいなので、新しい{species}は棚に置きました。',
    gave: '{species}を手放しました。',
    toTable: '{species}を卓に置きました。',
    toShelfMove: '{species}を棚に戻しました。',
    shelfFull: '棚がいっぱいです。',
    wateredOne: '{species}に水をやりました。', watered: '{n} 本に水をやりました。',
    fedOne: '{species}に施肥しました。', fed: '{n} 本に施肥しました。',
    schedWatered: '予定:{n} 本に水やり。', schedFed: '予定:{n} 本に施肥。',
    swept: '切り枝を {n} 本片付けました。',
    undone: '切り枝を樹に戻しました。',
    tooLate: 'もう戻せません。切り口から芽が動いています。',
    season: '{season}になりました。',
    photo: '写真帖に一枚加えました。', photoFailed: '写真を保存できませんでした。',
    sawMore: 'まだ切れていません。引き続けましょう。',
    sawHow: '枝を押さえたまま、前後に動かして挽きます。',
    needSaw: '太すぎます。鋸を使いましょう。',
    needCutter: 'この道具には太すぎます。又枝切りか鋸を。',
    wired: '{species}を針金で鉢に固定しました。', unwired: '針金を切りました。',
    weeded: '雑草を一本抜きました。',
    stonesFull: 'もう石を置く場所がありません。',
    bent: '針金を掛けて {deg}° 曲げました。', wireOff: '針金を外しました。枝は形を保ちます。', wireHow: '枝を押さえてドラッグすると曲がります。',
    jin: '{species}の枝を剥いで神にしました。', jinNo: '太すぎて剥げません。神は幹ではなく枝で作ります。'
  },
  hover: {
    cut: 'ここで切ると葉の {pct}% が落ちます',
    cutNo: 'この道具には太すぎます',
    saw: '鋸挽き:{pct}%',
    look: 'クリックでこの樹を見ます', shelf: 'クリックで卓へ運びます', turn: 'クリックでこの樹を見る、ドラッグで回す', can: '如雨露を持って鉢の上へ', piece: 'かごまでドラッグ',
    soil: 'クリックで石を置きます', stone: 'クリックで石を外します', weed: 'クリックで雑草を抜きます', wire: 'クリックで針金を掛ける/切る', tool: '持ち替える:{tool}',
    book: '本を開く', bend: 'ドラッグで針金を掛けて曲げる・針金のある枝はクリックで外す', jin: 'クリックで皮を剥ぎます(葉の {pct}% がなくなります)'
  },
  tour: [
    { t: '盆栽の部屋', b: '九本の小さな樹がある、静かな部屋です。ひととおりご案内しましょうか。二分ほどで、いつでもやめられます。' },
    { t: '部屋', b: '和室です。足もとは畳、紙の障子、床の間の掛け軸には「一期一会」。ドラッグで見回し、ホイールやピンチで近づきます。' },
    { t: '庭', b: '開けた障子の向こうに、砂紋を引いた砂、石灯籠、苔、塀の奥の竹。光は時刻とともに動き、庭は季節とともに変わります。' },
    { t: '棚', b: '飾らないあいだ、六本の樹がここで休んでいます。クリックすると卓へ運ばれます。卓に置けるのは三本までです。' },
    { t: '樹', b: '目の前の樹は{species}です。樹や鉢、卓をクリックすると、その樹に向き直ります。左上の名前をクリックすると、水・肥料・樹勢と、いま必要なことが読めます。' },
    { t: '道具', b: '道具入れに六つの道具が並んでいます。そこで、または下の列でクリックして持ち替えます。剪定鋏は新梢と小枝に。又枝切りは枝に。鋸はもっと太い枝に。枝を押さえて前後に引きます。' },
    { t: '細かな仕事', b: 'ピンセットは雑草を抜き、用土に石を置きます。針金は枝を曲げます。枝を押さえてドラッグしてください。神刀は枝の皮を剥ぎ、古木のしるしである白い枯れ枝にします。' },
    { t: '切ってみる', b: '枝にポインターを合わせると、切る位置に輪が出て、どれだけ葉が落ちるかが示されます。クリックで切ります。後悔したら「戻す」で枝が戻ります。' },
    { t: '水と肥料', b: '水やりと施肥は、必要なときに自動で行われます。ここから手でやることも、銅の如雨露を持って鉢の上にかざすこともできます。「掃除」は切り枝をかごに入れます。' },
    { t: 'そのほか', b: '樹:新しく育て、置き場所を替える。手入れ:予定、日当たり、時間の速さ。統計:これからの一年。写真帖:撮った写真。手引き:本当の盆栽の育て方。' },
    { t: '歩く、たずねる', b: '人の形のボタンで立ち上がり、部屋を歩いて庭へも出られます。そして何でもたずねられます。右クリックするか、「?」を押してからクリックしてください。' },
    { t: '禅', b: 'ただ眺めていたいときは、これで画面の表示がすべて消えます。画面の端にポインターを寄せるか、Esc を押せば戻ります。' },
    { t: '以上です', b: '点数も、勝ち負けもありません。樹はゆっくり育ちます。少し切って、しばらく眺めてください。' }
  ],
  guideTitle: '盆栽の手入れ',
  guide: [
    {
      h: 'この部屋で',
      items: [
        '枝に合わせると、落ちる部分が光ります。クリックで切ります。',
        '道具にはそれぞれ限度があります。鋏は小枝、又枝切りは枝、鋸は何でも。鋸は枝を押さえて前後に動かします。',
        '枝ぶり図は樹の構造図です。枝はまっすぐに、脇枝は左右に平らに描かれます。枝をクリックで拡大し、切る位置をクリックします。分かれ目の近くでは付け根に吸着します。',
        '「戻す」で最後の切り枝を元に戻せます。切り口が動き出すまでです。',
        '樹、鉢、用土、卓をクリックするとその樹にカメラが向きます。鉢をドラッグすると樹が回ります。切り枝はかごへ。',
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
        '松、真柏、杉は、枝に必ず葉を残します。針葉樹は葉のない枝から芽を吹かず、枯れて白い舎利になります。',
        'もみじ、楡、桜は古い枝からも芽を吹くので、強い剪定に耐えます。枝ぶりは冬に見えます。花ものは花のあとに切ります。'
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
      h: '鉢と根',
      items: [
        '重心が鉢の縁から大きく外へ出る樹は、針金で鉢に固定します。固定しないと根が緩んで傾きます。',
        '鉢の壁に届いた根は、向きを変えて壁沿いに回ります。根が鉢を一周すると樹は伸びなくなります。',
        '雑草は水と肥料を奪います。小さいうちに抜きましょう。'
      ]
    },
    {
      h: '光',
      items: ['松、真柏、杉は一日中の日なたを好みます。もみじと皐月は葉焼けするので半日陰に。ガジュマルは室内でも育ちます。']
    }
  ],
  species: {
    pine: { name: '黒松', blurb: '亀甲に割れる樹皮と、立ち上がる針葉。日なたを好み、乾かし気味に育てます。葉のない枝からは芽を吹きません。' },
    maple: { name: 'いろはもみじ', blurb: 'なめらかな灰色の肌と細かい小枝。木漏れ日を好み、強い日で葉が焼けます。秋に紅葉します。' },
    juniper: { name: '真柏', blurb: '赤く繊維状の樹皮、雲のような葉の棚、そして枝を剥いだ白い舎利。' },
    sakura: { name: '桜', blurb: '艶のある横縞の樹皮。春、葉より先に花が咲きます。剪定は花のあとに。' },
    elm: { name: '楡欅', blurb: 'まだらに剥がれる樹皮と、細かく分かれる小さな葉。丈夫で、どこからでも芽を吹きます。' },
    willow: { name: 'しだれ柳', blurb: '雨のように垂れる長い枝。伸びが早く、水をたいへん欲しがります。毎年冬に強く切り戻します。' },
    ginkgo: { name: '銀杏', blurb: '短い枝に付く扇形の葉と、炎のように立ち上がる枝。秋の一週間だけ、全身が黄金色になります。' },
    azalea: { name: '皐月', blurb: '小さな常緑の葉。晩春には葉が見えなくなるほど花が咲きます。ほかの樹と逆に、下枝ほど強く伸びます。' },
    wisteria: { name: '藤', blurb: 'ねじれる蔓を樹に仕立てます。春の二週間、紫の花房が長く垂れる、そのために育てる樹です。' },
    cedar: { name: '杉', blurb: 'まっすぐな幹に、短い枝が段々に重なります。参道の樹です。寒さで赤銅色になり、春にまた緑に戻ります。' },
    ficus: { name: 'ガジュマル', blurb: '艶のある葉と、根元でふくらむ白く太い幹。熱帯の常緑樹で、ほかの樹より弱い光の室内でも元気です。' },
    crabapple: { name: '花海棠', blurb: '春に白い花。花をそのままにしておくと小さな赤い実がなり、秋まで枝に残ります。' }
  },
  styles: {
    chokkan: { name: '直幹', note: 'まっすぐに立ち、上へ細くなる幹。頭が根元の真上にあります。' },
    moyogi: { name: '模様木', note: '幹が曲を描き、曲がりの外側から枝が出ます。' },
    shakan: { name: '斜幹', note: '光を求めて伸びたように、樹全体が傾きます。' },
    fukinagashi: { name: '吹き流し', note: '幹も枝も、風下へ一方向に流れます。' },
    hankengai: { name: '半懸崖', note: '幹が鉢の縁を越え、鉢の高さあたりまで下がります。' },
    kengai: { name: '懸崖', note: '崖に生える樹のように、幹が鉢底より下まで落ちます。' },
    bunjingi: { name: '文人木', note: '細く高い幹がゆらぎ、葉は上のほうにわずかだけ。' },
    hokidachi: { name: '箒立ち', note: '短くまっすぐな幹から、細い枝が扇のように分かれます。' },
    sokan: { name: '双幹', note: 'ひとつの根から二本の幹。一方がはっきりと親です。' },
    kabudachi: { name: '株立ち', note: 'ひとつの株から何本もの幹が立ちます。伐られてまた芽吹いた樹のように。' },
    yoseue: { name: '寄せ植え', note: '一つの鉢に何本も植え、いちばん高い樹を中心から外します。遠くから見た林の景色です。' },
    shidare: { name: '枝垂れ', note: '枝は少し上がってから下がり、枝先はまっすぐ垂れます。' },
    ishizuki: { name: '石付き', note: '樹が石を抱き、根が石の肌を伝って用土まで下ります。' }
  }
}

const zh: Strings = {
  loading: '正在布置房间…',
  noWebgl: '此浏览器无法启动 WebGL。',
  ui: {
    water: '水分', food: '肥料', health: '树势', pot: '盆',
    waterTip: '盆土的湿度', foodTip: '溶在盆土里的养分', healthTip: '树势:取决于水、根部的空气、光照和肥料', potTip: '根系能养活的叶量中,已经用掉的比例',
    day: '第 {n} 天', skipTo: '跳到',
    trees: '树', doWater: '浇水', feed: '施肥', sweep: '清扫', undo: '撤销', care: '养护', stats: '统计', guide: '指南', photos: '相册', photo: '拍照',
    table: '桌面', shelf: '架子', garden: '庭院', branchView: '枝干图', roots: '根',
    music: '音乐', fullscreen: '全屏', close: '关闭',
    collection: '收藏', onTable: '桌上', onShelf: '架上', toTable: '搬到桌上', toShelf: '放回架上', look: '查看', giveAway: '送人',
    sure: '确定?', grow: '培育一棵新树', growThis: '就种这一棵', another: '换一棵', style: '树形', letDecide: '让树自己决定', turn: '转动', moveLeft: '左移', moveRight: '右移', details: '这棵树',
    schedule: '日程', watering: '浇水', feeding: '施肥', off: '手动', whenDry: '干了再浇', every: '每', days: '天',
    restInWinter: '冬季停肥', waterAll: '现在全部浇水', feedAll: '现在全部施肥',
    sunlight: '日照', time: '时间', pause: '暂停', volume: '音量',
    waterSound: '浇水的声音', waterAnim: '显示水壶和水花', showCan: '把水壶留在桌上', showKeys: '在按钮上显示按键',
    tableWood: '桌子',
    pruneGuide: '修剪提示', pruneGuideTip: '给长出老枝两节以外的新梢上色:这些就是该剪回的部分。',
    soil: '盆土', driesIn: '{n} 天后变干', year: '未来一年',
    scopeTable: '桌上的树', scopeAll: '全部的树',
    allGood: '按这个日程,每棵树全年都健康。',
    someBad: '按这个日程,{m} 棵树中有 {n} 棵会出问题。',
    perYear: '每年浇水 {w} 次 · 施肥 {f} 次',
    statsNote: '只按日程、不做任何手动养护,把每棵树往后推算一年。',
    cuts: '次修剪', tidied: '已清理', age: '{n} 天', never: '仅手动', options: '选项', empty: '桌上是空的。从架上搬一棵树过来。',
    feedTitle: '今天', noEvents: '还没有动静。指向一根枝条试试。',
    height: '树高', spread: '冠幅', trunk: '干粗', shoots: '生长点', leaves: '叶簇', deadwood: '舍利神枝', newGrowth: '徒长枝', potShape: '盆', balance: '稳固', seed: '种子', weeds: '杂草',
    stable: '稳', leaning: '倾斜', wiredIn: '已用铝线固定', cm: '{n} 厘米',
    seeRoots: '看根', hideRoots: '收起',
    photoBook: '相册', noPhotos: '还没有照片。按一下相机。', hang: '挂到墙上', takeDown: '取下', download: '保存', remove: '删除', hung: '挂在墙上',
    saved: '已保存在此浏览器', savedKept: '已保存在此浏览器(受保护)',
    keys: '按键', version: '第 {v} 版',
    snap: '吸附到枝基', snapOff: '关', snapSmall: '靠近时', snapWide: '较宽',
    wholeTree: '整棵树', branchPick: '点击一根枝条放大查看。', branchCut: '点击在这里剪。', atBase: '枝条基部', thick: '粗 {n} 毫米', falls: '叶量的 {pct}%', tooThick: '这把工具剪不动',
    walk: '走动', walkTip: '在房间和庭院里走走', walkHelp: 'W A S D 或方向键行走 · 拖动环顾 · 按 V 返回', walkTouch: '按住方向键行走 · 拖动环顾', ask: '这是什么?', askTip: '然后点击任何东西查看说明(也可以右键点击)', askOn: '点击想了解的东西。', tools: '工具', meters: '树',
    notes: '这棵树的记录', zen: '禅', zenTip: '隐藏全部界面,只是静静地看(H)', zenBack: '显示界面', zenHint: '把鼠标移到屏幕边缘,或按 Esc,界面就会回来。',
    tour: '开始导览', tourNext: '下一步', tourBack: '上一步', tourSkip: '结束导览', tourBegin: '开始', tourYes: '带我看看', tourNo: '我自己逛逛', tourAgain: '随时可以从“指南”里重新导览。',
    code: '编码', copy: '复制', copied: '已复制', fromCode: '按编码培育', codeHint: '例如 pine-moyogi-vq7', codeTip: '同一个编码永远长出同一棵树。编码记录的是树最初的样子,不包括之后的修剪。', badCode: '这不是树的编码。',
    startOver: '重新开始整个庭院', startOverSure: '把所有的树送走,重新开始?', startOverTip: '把全部收藏换成庭院最初的九棵树。'
  },
  keys: [
    ['1 – 9', '查看某棵树'], ['A  S  D', '桌面、架子、庭院'], ['Q W E R T Y', '剪刀、凹口剪、锯、镊子、铝线、神枝刀'],
    ['V', '四处走动'], ['右键点击', '这是什么?'], ['H', '禅:隐藏界面'],
    ['B', '枝干图'], ['X', '根'], ['Space', '暂停'], ['Z', '撤销'], ['P', '拍照'], ['F', '全屏'],
    ['[  ]', '在桌上移动树'], [',  .', '转动树'], ['方向键', '平移视角'], ['右键拖动', '平移视角']
  ],
  seasons: { spring: '春', summer: '夏', autumn: '秋', winter: '冬' },
  verdict: { ok: '健康', dry: '缺水', wet: '过湿', hungry: '缺肥', rich: '肥过多' },
  tools: {
    shears: { name: '修枝剪', use: '修枝剪:剪新梢和细枝。按住划过可以连续修剪。' },
    cutter: { name: '凹口剪', use: '凹口剪:手指粗细以内的枝,贴着分叉平整剪下。' },
    saw: { name: '锯', use: '手锯:更粗的枝。按住枝条来回拉动。' },
    tweezers: { name: '镊子', use: '镊子:掐嫩芽、拔杂草,在盆土上摆放或取走石头。' },
    wire: { name: '铝线', use: '铝线:拖动枝条给它缠线并弯曲;点击缠了线的枝条把线取下。点击花盆把树固定。' },
    knife: { name: '神枝刀', use: '神枝刀:点击枝条剥去树皮,留下泛白的枯枝“神枝”。' }
  },
  woods: { walnut: '胡桃木', keyaki: '榉木', cedar: '杉木', ebony: '乌木' },
  shapes: { round: '圆盆', oval: '椭圆盆', rect: '长方盆', square: '方盆', hex: '六角盆', drum: '鼓钉盆' },
  hint: {
    dry: '盆土干了,该浇水了。',
    wet: '根部缺少空气。等盆土干了再浇水。',
    lessLight: '对{species}来说日照太强,把光调暗些。',
    moreLight: '{species}需要更多光照。',
    rich: '土里肥料太多。停止施肥,让浇水把它冲走。',
    hungry: '树缺肥了,该施肥了。',
    othersDry: '还有 {n} 棵树干了。',
    loose: '树在盆里歪了。用铝线固定,或者修剪偏重的一侧。',
    weeds: '长杂草了。用镊子拔掉。',
    winter: '冬季休眠。现在最容易看清枝干的结构。',
    full: '盆已经满了。修剪一下,给新芽腾出地方。'
  },
  event: {
    full: '收藏已满。送走一棵才有位置。',
    grew: '新添了一棵{species}。',
    toShelf: '桌上满了,新的{species}放在了架子上。',
    gave: '{species}送人了。',
    toTable: '{species}搬到了桌上。',
    toShelfMove: '{species}放回了架上。',
    shelfFull: '架子满了。',
    wateredOne: '给{species}浇了水。', watered: '已给 {n} 棵树浇水。',
    fedOne: '给{species}施了肥。', fed: '已给 {n} 棵树施肥。',
    schedWatered: '日程:浇水 {n} 棵。', schedFed: '日程:施肥 {n} 棵。',
    swept: '清扫了 {n} 段剪下的枝叶。',
    undone: '剪下的枝接回去了。',
    tooLate: '来不及撤销了:伤口已经萌芽。',
    season: '{season}天到了。',
    photo: '照片已收进相册。', photoFailed: '照片没能保存。',
    sawMore: '还没锯断。继续拉。',
    sawHow: '按住枝条,来回拉动来锯。',
    needSaw: '太粗了,用锯吧。',
    needCutter: '这把工具剪不动。换凹口剪或者锯。',
    wired: '{species}已用铝线固定在盆里。', unwired: '铝线剪断了。',
    weeded: '拔掉了一棵杂草。',
    stonesFull: '放不下更多石头了。',
    bent: '缠线并弯了 {deg}°。', wireOff: '线取下了,枝条保持形状。', wireHow: '按住枝条拖动来弯曲它。',
    jin: '{species}的一根枝剥成了神枝。', jinNo: '太粗了,剥不动。神枝用枝条做,不用主干。'
  },
  hover: {
    cut: '这一剪会去掉 {pct}% 的叶子',
    cutNo: '这把工具剪不动这么粗的枝',
    saw: '锯到 {pct}%',
    look: '点击查看这棵树', shelf: '点击搬到桌上', turn: '点击查看这棵树,拖动转动', can: '拿起水壶,举到盆的上方', piece: '拖到篮子里',
    soil: '点击在这里放一块石头', stone: '点击取走石头', weed: '点击拔掉杂草', wire: '点击固定或剪断铝线', tool: '拿起:{tool}',
    book: '打开这本书', bend: '拖动给这根枝缠线并弯曲 · 点击缠了线的枝取下铝线', jin: '点击剥皮(会失去 {pct}% 的叶子)'
  },
  tour: [
    { t: '盆景之室', b: '这是一间安静的屋子,里面有九棵小树。要不要带你看一圈?大约两分钟,随时可以停下。' },
    { t: '房间', b: '一间和室:脚下是榻榻米,四周是纸糊的障子,壁龛里的挂轴写着“一期一会”。拖动可以环顾四周,滚轮或双指可以凑近。' },
    { t: '庭院', b: '拉开的障子外面:耙过的白砂、石灯笼、青苔,还有围墙后面的竹子。光线随时辰移动,庭院随季节变化。' },
    { t: '架子', b: '六棵树平时在这里休息。点击其中一棵,它就会被搬到桌上。桌上一次能放三棵。' },
    { t: '你的树', b: '眼前这一棵是{species}。点击任何一棵树、它的盆或几架,镜头就会转向它。点击左上角的名字,可以看它的状况:水分、肥料、树势,以及它需要什么。' },
    { t: '工具', b: '工具卷里有六件工具。在那里点击,或者在下面的工具栏上选。修枝剪剪新梢和细枝,凹口剪剪枝条,更粗的用锯:按住枝条来回拉。' },
    { t: '细活', b: '镊子拔杂草、在盆土上摆石头。铝线用来弯枝:按住枝条拖动。神枝刀把枝条剥成银白的枯枝,那是老树的标记。' },
    { t: '剪一刀', b: '把指针移到枝条上。圆环标出下剪的位置,一行字告诉你会带走多少叶子。点击就剪。后悔了,“撤销”会把枝接回去。' },
    { t: '水和肥', b: '树需要的时候会自动浇水、施肥。你也可以在这里手动来,或者拿起铜水壶举到盆的上方。“清扫”会把剪下的枝叶收进篮子。' },
    { t: '其他', b: '树:培育新树、调换位置。养护:日程、日照、时间的快慢。统计:未来一年。相册:你拍的照片。指南:真正的盆景是怎么养的。' },
    { t: '走走,问问', b: '点那个行走的小人就能站起来,在房间里走动,还可以走到庭院里。任何东西都可以问:右键点击它,或者先按“?”再点击它。' },
    { t: '禅', b: '只想静静地看的时候,它会把屏幕上的一切都藏起来。把鼠标移到屏幕边缘,或按 Esc,就都回来了。' },
    { t: '就这些', b: '没有分数,也没有输赢。树长得很慢。剪一点,然后看一会儿。' }
  ],
  guideTitle: '盆景的养护',
  guide: [
    {
      h: '在这个房间里',
      items: [
        '指向一根枝条,会掉下来的部分就会发亮。点击剪下。',
        '每把工具都有限度。修枝剪剪细枝,凹口剪剪枝条,锯什么都能锯:按住木头来回拉。',
        '枝干图是树的结构示意图:每根枝画成直线,侧枝平铺在两旁。点击一根枝放大,再点击要剪的位置。靠近分叉处会吸附到枝条基部。',
        '“撤销”能把最后剪下的枝接回去,直到伤口开始生长为止。',
        '点击树、花盆、盆土或几架,镜头就会转向那棵树;拖动花盆可以转动它。把剪下的枝叶拖进篮子。',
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
        '松、真柏和柳杉:枝上一定要留绿叶。针叶树的光枝不会发芽,只会枯成银白的舍利。',
        '槭树、榆树和樱花能从老枝发芽,经得起重剪。冬天最能看清骨架。观花的树要在花后修剪。'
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
      h: '盆与根',
      items: [
        '重心远远探出盆沿的树,要用铝线固定在盆里,否则根会松动,树会歪。',
        '根长到盆壁就会拐弯,沿着盆壁绕行。等根绕满一圈,树就不再生长了。',
        '杂草会抢水抢肥。趁小拔掉。'
      ]
    },
    {
      h: '光',
      items: ['松、真柏和柳杉喜欢全日照。槭树和皋月杜鹃怕晒,适合半阴。榕树在室内也能长好。']
    }
  ],
  species: {
    pine: { name: '日本黑松', blurb: '龟裂的树皮,挺立的针叶。喜欢全日照,两次浇水之间要让土干一干。光枝不会发芽。' },
    maple: { name: '鸡爪槭', blurb: '光滑的灰色树皮,细密的小枝。喜欢散射光,烈日下叶子会焦,秋天变红。' },
    juniper: { name: '真柏', blurb: '红褐色的纤维状树皮,云片一样的鳞叶,还有剥去树皮后银白的舍利干。' },
    sakura: { name: '樱花', blurb: '有光泽的横纹树皮。春天先花后叶,所以要在花落之后修剪。' },
    elm: { name: '榔榆', blurb: '斑驳剥落的树皮,细小的叶子能分枝成细密的圆冠。皮实,哪里都能发芽。' },
    willow: { name: '垂柳', blurb: '长长的枝条像雨丝一样垂下。长得快,特别喜水,每年冬天都要重剪。' },
    ginkgo: { name: '银杏', blurb: '短枝上长着扇形的叶,枝条像火焰一样向上。秋天有一个星期,整棵树一片金黄。' },
    azalea: { name: '皋月杜鹃', blurb: '常绿的小叶。暮春花开得把叶子都遮住。和多数树相反,它下部的枝长得最旺。' },
    wisteria: { name: '紫藤', blurb: '把缠绕的藤养成树。为的是春天那两个星期,紫色的花串长长垂下。' },
    cedar: { name: '日本柳杉', blurb: '笔直的树干,短枝一层叠一层,是神社参道上的树。天冷时变成古铜色,春天又转绿。' },
    ficus: { name: '榕树', blurb: '油亮的叶子,基部膨大的粗壮白干。热带常绿树,在比别的树更暗的室内也长得好。' },
    crabapple: { name: '垂丝海棠', blurb: '春天开白花。花不摘的话会结出小红果,一直挂到秋天。' }
  },
  styles: {
    chokkan: { name: '直干式', note: '树干笔直,向上渐细,树顶正对根基。' },
    moyogi: { name: '曲干式', note: '树干蜿蜒而上,枝条长在每个弯的外侧。' },
    shakan: { name: '斜干式', note: '整棵树倾向一边,像是朝着光生长。' },
    fukinagashi: { name: '风吹式', note: '树干和枝条都向同一个方向飘去。' },
    hankengai: { name: '半悬崖式', note: '树干探出盆沿,垂到与盆大致相平的高度。' },
    kengai: { name: '悬崖式', note: '树干垂到盆底以下,像长在崖壁上的树。' },
    bunjingi: { name: '文人木', note: '细高而曲折的树干,只在顶部留少许枝叶。' },
    hokidachi: { name: '帚立式', note: '短而直的树干,向上分出扇形的细枝。' },
    sokan: { name: '双干式', note: '一个根上长出两根树干,主次分明。' },
    kabudachi: { name: '丛生式', note: '几根树干从同一个基部长出,像被砍伐后重新萌发的树。' },
    yoseue: { name: '丛林式', note: '一个浅盆里种许多棵,最高的一棵偏离中心,像远望的一片树林。' },
    shidare: { name: '垂枝式', note: '枝条先微微上扬再垂落,枝梢笔直下垂。' },
    ishizuki: { name: '附石式', note: '树抱着石头,根沿着石面一直伸到盆土里。' }
  }
}

export const STRINGS: Record<Lang, Strings> = { en, ja, zh }

/** Fill `{name}` slots in a string. */
export function fill (s: string, args?: Record<string, string | number>): string {
  return args ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(args[k] ?? '')) : s
}
