export type RobotMachineId = 'hexapod' | 'rover' | 'arm6' | 'dog' | 'drone';

export type RoboticsLabTabId =
  | 'explore'
  | 'assemble'
  | 'code'
  | 'sensors'
  | 'control'
  | 'calculators'
  | 'parts';

export interface RobotPartSpec {
  id: string;
  name: string;
  nameAr: string;
  category: string;
  categoryAr: string;
  fn: string;
  fnAr: string;
  spec: string;
  specAr: string;
}

export interface RobotAssemblyStep {
  partIds: string[];
  title: string;
  titleAr: string;
  desc: string;
  descAr: string;
}

export interface RobotSliderSpec {
  id: string;
  label: string;
  labelAr: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit: string;
}

export interface RobotPoseAction {
  id: string;
  label: string;
  labelAr: string;
  primary?: boolean;
}

export interface RobotMachineSpec {
  id: RobotMachineId;
  name: string;
  nameAr: string;
  title: string;
  titleAr: string;
  subtitle: string;
  subtitleAr: string;
  sliders: RobotSliderSpec[];
  actions: RobotPoseAction[];
  parts: RobotPartSpec[];
  assemblySteps: RobotAssemblyStep[];
  note: string;
  noteAr: string;
}

export const ROBOT_MACHINES: RobotMachineSpec[] = [
  {
    id: 'hexapod',
    name: '18-DOF Hexapod',
    nameAr: 'هيكسابود 18 مفصل CAD',
    title: 'CNC-Machined 18-DOF Hexapod Robot',
    titleAr: 'روبوت هيكسابود سداسي الأرجل بـ 18 سيرفو',
    subtitle: 'Carbon-fiber twin decks, anodized CNC leg brackets, vision camera & tripod gait kinematics',
    subtitleAr: 'هيكل كربون مزدوج الطبقات وأذرع ألمنيوم مؤكسد وكاميرا أمامية وحركة مشي ثلاثية Tripod',
    note: 'Inspect the SolidWorks-style CAD assembly with punched carbon plates, CNC femur/tibia brackets, M3 fasteners, and servo cable harnesses. Switch between Tripod Walk, Crouch-Stand, and Wave motions or adjust height live.',
    noteAr: 'استكشف نموذج CAD الهندسي بدقة عالية: صفائح كربون مثقبة وأذرع CNC مؤكسدة ومسامير M3 وكابلات سيرفو. بدّل بين أوضاع المشي الثلاثي والانحناء والوقوف والتلويح أو عدّل الارتفاع مباشرة.',
    sliders: [
      { id: 'height', label: 'Body Height', labelAr: 'ارتفاع الجسم', min: 0.55, max: 1.45, step: 0.02, defaultValue: 1.02, unit: 'm' },
      { id: 'speed', label: 'Gait Speed', labelAr: 'سرعة المشي', min: 0, max: 2.5, step: 0.05, defaultValue: 1.15, unit: '×' },
      { id: 'spread', label: 'Stance Spread', labelAr: 'اتساع الوقوف', min: -18, max: 24, step: 1, defaultValue: 0, unit: '°' },
      { id: 'femur', label: 'Femur Pitch', labelAr: 'ميل الفخذ', min: -25, max: 35, step: 1, defaultValue: 12, unit: '°' },
      { id: 'tibia', label: 'Tibia Angle', labelAr: 'زاوية الساق', min: -35, max: 30, step: 1, defaultValue: -18, unit: '°' },
    ],
    actions: [
      { id: 'tripod', label: 'Tripod Gait', labelAr: 'مشي ثلاثي', primary: true },
      { id: 'crouch', label: 'Crouch → Stand', labelAr: 'انحناء ← وقوف' },
      { id: 'stand', label: 'Inspection Pose', labelAr: 'وقوف ثابت' },
      { id: 'wave', label: 'Leg Wave', labelAr: 'تلويح' },
    ],
    parts: [
      { id: 'chassis', name: 'Carbon Fiber Decks', nameAr: 'صفائح ألياف الكربون', category: 'Frame', categoryAr: 'الهيكل', fn: 'Machined chamfered top and bottom decks with weight-relief slots and brass standoffs.', fnAr: 'ألواح علوية وسفلية مثقبة لتخفيف الوزن ومثبتة بفواصل نحاسية وسلاسل M3.', spec: '3 mm twill carbon fiber + M3 standoffs', specAr: 'كربون 3 مم + فواصل سداسية' },
      { id: 'electronics', name: '18-Ch Servo Controller', nameAr: 'متحكم السيرفو 18 قناة', category: 'Brain', categoryAr: 'التحكم', fn: 'Distributes regulated 6 V bus power and synchronized PWM signals to all 18 leg servos.', fnAr: 'يوزع طاقة 6 فولت المنظمة وإشارات PWM المتزامنة لكل محركات الأرجل الـ 18.', spec: 'STM32 / RP2040 + dual PCA9685 PWM', specAr: 'معالج STM32 مع PCA9685 مزدوج' },
      { id: 'camera', name: 'Front Vision Module', nameAr: 'وحدة الكاميرا الأمامية', category: 'Sense', categoryAr: 'الاستشعار', fn: 'Recessed optical camera housing with sapphire lens and machined silver bezel for terrain tracking.', fnAr: 'عدسة زجاجية داخل حاضنة معدنية أمامية لتتبع العوائق والرؤية الحاسوبية.', spec: 'Wide-FOV optical module + status LEDs', specAr: 'كاميرا واسعة الزاوية مع إضاءة حالة' },
      { id: 'coxa', name: 'CNC Coxa Brackets ×6', nameAr: 'مفاصل الورك CNC ×6', category: 'Joints', categoryAr: 'المفاصل', fn: 'Anodized green aluminum U-brackets enabling horizontal yaw sweep for each of the 6 legs.', fnAr: 'حوامل ألمنيوم مؤكسد تتيح الدوران الأفقي لكل رجل من الأرجل الستة.', spec: '6061-T6 anodized green + metal horn', specAr: 'ألمنيوم 6061-T6 مؤكسد أخضر' },
      { id: 'femur', name: 'Femur Link Plates ×6', nameAr: 'أذرع الفخذ المثقبة ×6', category: 'Linkage', categoryAr: 'الأذرع', fn: 'Twin curved extruded plates with lightening pockets and stainless cross-spacers.', fnAr: 'صفائح مزدوجة منحنية بفتحات دائرية لتقليل الكتلة مع فواصل صلب.', spec: '2.5 mm CNC aluminum + M3 socket bolts', specAr: 'ألمنيوم CNC بسماكة 2.5 مم' },
      { id: 'tibia', name: 'Tibia Legs & Feet ×6', nameAr: 'السيقان والأقدام المطاطية ×6', category: 'Contact', categoryAr: 'التلامس', fn: 'Tapered curved lower links ending in shock-absorbing ribbed rubber foot pads.', fnAr: 'سيقان سفلية مدببة تنتهي بأقدام مطاطية ماصة للصدمات لثبات عالٍ.', spec: 'Rubber hemisphere pads + ankle collar', specAr: 'وسائد مطاطية محززة + ياقة معدنية' },
      { id: 'servos', name: 'High-Torque Servos ×18', nameAr: 'محركات سيرفو ×18', category: 'Actuator', categoryAr: 'المحركات', fn: 'Three digital metal-gear servos per leg deliver full 3-DOF inverse kinematics.', fnAr: 'ثلاثة محركات تروس معدنية لكل رجل تمنح حرية حركة ثلاثية كاملة.', spec: '20–25 kg·cm digital coreless servos', specAr: 'عزم 20–25 كجم·سم تروس معدنية' },
    ],
    assemblySteps: [
      { partIds: ['chassis'], title: 'Stack carbon decks on standoffs', titleAr: 'تثبيت ألواح الكربون بالفواصل', desc: 'Join top and bottom chamfered plates with 8 hex standoffs.', descAr: 'اربط الصفيحة السفلية والعلوية بـ 8 فواصل سداسية.' },
      { partIds: ['electronics', 'camera'], title: 'Install servo controller & camera', titleAr: 'تركيب وحدة التحكم والكاميرا', desc: 'Slide the dual-PWM carrier board and front camera bezel into the bay.', descAr: 'أدخل لوحة التحكم وثبت وحدة الكاميرا الأمامية.' },
      { partIds: ['coxa', 'servos'], title: 'Mount 6 coxa hip brackets', titleAr: 'تركيب مفاصل الورك الستة', desc: 'Bolt anodized green yaw brackets around the hexagonal perimeter.', descAr: 'ثبت حوامل الألمنيوم الخضراء حول محيط الهيكل.' },
      { partIds: ['femur'], title: 'Attach twin CNC femur plates', titleAr: 'تركيب أذرع الفخذ المزدوجة', desc: 'Fasten curved lightening-pocket plates and braided servo cables.', descAr: 'اربط الصفائح المثقبة ومرر كابلات السيرفو نحو الجسم.' },
      { partIds: ['tibia'], title: 'Fit tibia links & rubber feet', titleAr: 'تثبيت السيقان والأقدام المطاطية', desc: 'Close the 18-DOF tripod kinematic chain and verify level ground contact.', descAr: 'أكمل سلسلة الحركة الـ 18 وتأكد من استقرار جميع الأقدام.' },
    ],
  },
  {
    id: 'rover',
    name: 'Rover + Arm',
    nameAr: 'روبوت بعجلات + ذراع',
    title: 'Rover with 4-Joint Robotic Arm',
    titleAr: 'مركبة استكشاف مع ذراع 4 مفاصل',
    subtitle: 'Mobile chassis with L298N drive, HC-SR04 sonar, and articulated MG996R/SG90 arm',
    subtitleAr: 'هيكل متحرك بدرايفر L298N وحساس مسافة HC-SR04 وذراع آلية بـ 4 مفاصل',
    note: 'Drive with W/A/S/D or the directional pad. Drag any joint slider or click a 3D part to inspect its electrical spec.',
    noteAr: 'تحكم بالقيادة عبر W/A/S/D أو أزرار الاتجاهات. اسحب منزلقات المفاصل أو اضغط على أي جزء ثلاثي الأبعاد لفحص مواصفاته.',
    sliders: [
      { id: 'base', label: '1. Base Yaw', labelAr: '1. دوران القاعدة', min: 0, max: 180, step: 1, defaultValue: 90, unit: '°' },
      { id: 'shoulder', label: '2. Shoulder', labelAr: '2. الكتف', min: 15, max: 165, step: 1, defaultValue: 72, unit: '°' },
      { id: 'elbow', label: '3. Elbow', labelAr: '3. المرفق', min: 25, max: 175, step: 1, defaultValue: 118, unit: '°' },
      { id: 'wrist', label: '4. Wrist', labelAr: '4. المعصم', min: 20, max: 160, step: 1, defaultValue: 95, unit: '°' },
      { id: 'grip', label: '5. Gripper', labelAr: '5. المقبض', min: 0, max: 100, step: 1, defaultValue: 42, unit: '%' },
    ],
    actions: [
      { id: 'home', label: 'Home', labelAr: 'الرئيسي', primary: true },
      { id: 'reach', label: 'Reach', labelAr: 'تمدد' },
      { id: 'up', label: 'Point Up', labelAr: 'للأعلى' },
      { id: 'fold', label: 'Fold', labelAr: 'طي' },
    ],
    parts: [
      {
        id: 'chassis',
        name: 'Chassis Plate',
        nameAr: 'لوح الهيكل',
        category: 'Frame',
        categoryAr: 'الهيكل',
        fn: 'Rigid baseplate supporting motors, battery, driver, and arm turntable on brass standoffs.',
        fnAr: 'قاعدة صلبة تحمل المحركات والبطارية والدرايفر وقرص الذراع عبر فواصل نحاسية.',
        spec: '2–3 mm anodized aluminium or acrylic sheet',
        specAr: 'ألمنيوم أو أكريليك بسماكة 2 إلى 3 مم',
      },
      {
        id: 'motors',
        name: 'Gear Motors ×4',
        nameAr: 'محركات تروس ×4',
        category: 'Drive',
        categoryAr: 'الحركة',
        fn: 'Brushed DC motors paired with gearboxes that trade rotational speed for pushing torque.',
        fnAr: 'محركات DC مع علبة تروس لتحويل السرعة العالية إلى عزم دفع قوي.',
        spec: 'Yellow TT motor: 3–6 V, 1:48 gearbox',
        specAr: 'محرك TT قياسي: 3–6 فولت، نسبة تخفيض 1:48',
      },
      {
        id: 'wheels',
        name: 'Wheels ×4',
        nameAr: 'عجلات مطاطية ×4',
        category: 'Drive',
        categoryAr: 'الحركة',
        fn: 'High-grip rubber tyres pressed onto motor shafts for differential skid-steering.',
        fnAr: 'إطارات مطاطية عالية الثبات تتيح الدوران التفاضلي عبر تفاوت سرعة الجانبين.',
        spec: '65 mm OD rubber tread wheels',
        specAr: 'قطر خارجي 65 مم بسطح مطاطي مانع للانزلاق',
      },
      {
        id: 'battery',
        name: '2S Battery Pack',
        nameAr: 'بطارية 2S ليثيوم',
        category: 'Power',
        categoryAr: 'الطاقة',
        fn: 'Supplies high-current motor power and regulated logic power; mounted low for stability.',
        fnAr: 'تغذي المحركات والمنطق الكهربائي وتوضع في الأسفل لتعزيز مركز الثقل.',
        spec: '2× 18650 Li-ion in series: 7.4 V nominal',
        specAr: 'خليتا 18650 على التوالي: جهد اسمي 7.4 فولت',
      },
      {
        id: 'driver',
        name: 'L298N Motor Driver',
        nameAr: 'درايفر محركات L298N',
        category: 'Power',
        categoryAr: 'الطاقة',
        fn: 'Dual H-bridge that reverses motor polarity and controls speed via PWM from microcontroller pins.',
        fnAr: 'قنطرة H مزدوجة لعكس اتجاه المحركات والتحكم بالسرعة عبر إشارة PWM.',
        spec: 'Dual H-bridge, up to 2 A per channel',
        specAr: 'قنطرة H مزدوجة، حتى 2 أمبير لكل قناة',
      },
      {
        id: 'controller',
        name: 'Controller Board',
        nameAr: 'لوحة التحكم',
        category: 'Brain',
        categoryAr: 'المتحكم',
        fn: 'Runs firmware, polls sensors, outputs servo PWM signals, and drives H-bridge direction lines.',
        fnAr: 'تشغل الكود وتقرأ الحساسات وترسل نبضات PWM للسيرفو واتجاه المحركات للدرايفر.',
        spec: 'ATmega328P, 16 MHz, 14 digital (6 PWM), 8 analog',
        specAr: 'معالج ATmega328P بسرعة 16 MHz و6 مخارج PWM',
      },
      {
        id: 'imu',
        name: 'IMU Sensor',
        nameAr: 'حساس الميلان IMU',
        category: 'Sense',
        categoryAr: 'الاستشعار',
        fn: 'Measures chassis tilt, acceleration, and angular turn rate over the I2C bus.',
        fnAr: 'يقيس الميلان والتسارع ومعدل الدوران عبر ناقل I2C.',
        spec: 'MPU-6050: 3-axis gyro + 3-axis accelerometer',
        specAr: 'شريحة MPU-6050: جيروسكوب + مقياس تسارع ثلاثي',
      },
      {
        id: 'sonar',
        name: 'Ultrasonic Sensor',
        nameAr: 'حساس المسافة',
        category: 'Sense',
        categoryAr: 'الاستشعار',
        fn: 'Emits a 40 kHz chirp and times the echo return to compute obstacle distance.',
        fnAr: 'يطلق نبضة فوق صوتية 40 kHz ويقيس زمن الصدى لحساب المسافة.',
        spec: 'HC-SR04: 2–400 cm range, 5 V supply',
        specAr: 'حساس HC-SR04: مدى 2 إلى 400 سم، تغذية 5 فولت',
      },
      {
        id: 'baseServo',
        name: 'Base Servo (J1)',
        nameAr: 'سيرفو القاعدة (J1)',
        category: 'Arm',
        categoryAr: 'الذراع',
        fn: 'Rotates the entire arm assembly left and right around the vertical turntable axis.',
        fnAr: 'يدير الذراع كاملة يميناً ويساراً حول المحور الرأسي للقرص.',
        spec: 'MG996R metal-gear: 9.4 kg·cm @ 4.8 V',
        specAr: 'سيرفو MG996R بتروس معدنية: عزم 9.4 كجم·سم',
      },
      {
        id: 'shoulderServo',
        name: 'Shoulder Servo (J2)',
        nameAr: 'سيرفو الكتف (J2)',
        category: 'Arm',
        categoryAr: 'الذراع',
        fn: 'Lifts the upper arm and carries the largest gravitational torque load.',
        fnAr: 'يرفع الجزء العلوي من الذراع ويتحمل أكبر عزم جاذبية.',
        spec: 'MG996R metal-gear high-torque servo',
        specAr: 'سيرفو MG996R معدني عالي العزم',
      },
      {
        id: 'links',
        name: 'Arm Links',
        nameAr: 'وصلات الذراع',
        category: 'Frame',
        categoryAr: 'الهيكل',
        fn: 'Lightweight structural brackets whose lengths determine reach and workspace radius.',
        fnAr: 'أذرع معدنية خفيفة تحدد أطوالها مدى الوصول ونطاق عمل الروبوت.',
        spec: 'Upper arm ~10 cm, forearm ~8.5 cm',
        specAr: 'الذراع العلوي 10 سم، الساعد 8.5 سم',
      },
      {
        id: 'elbowServo',
        name: 'Elbow Servo (J3)',
        nameAr: 'سيرفو المرفق (J3)',
        category: 'Arm',
        categoryAr: 'الذراع',
        fn: 'Bends the forearm to control reach height and horizontal extension.',
        fnAr: 'يثني الساعد للتحكم بارتفاع وامتداد الذراع.',
        spec: 'MG996R metal-gear servo',
        specAr: 'سيرفو MG996R بتروس معدنية',
      },
      {
        id: 'wristServo',
        name: 'Wrist Servo (J4)',
        nameAr: 'سيرفو المعصم (J4)',
        category: 'Arm',
        categoryAr: 'الذراع',
        fn: 'Tilts the gripper to keep jaws level or angled toward target parts.',
        fnAr: 'يميل المقبض لمحاذاة الفكين مع الجسم المراد الإمساك به.',
        spec: 'SG90 micro servo: 1.8 kg·cm, 9 g',
        specAr: 'سيرفو صغير SG90: عزم 1.8 كجم·سم، وزن 9 جم',
      },
      {
        id: 'gripper',
        name: 'Gripper Jaws',
        nameAr: 'المقبض الآلي',
        category: 'End Effector',
        categoryAr: 'أداة النهاية',
        fn: 'Dual geared jaws driven by a micro servo to grasp and release small objects.',
        fnAr: 'فكان متعاشقان يتحركان بسيرفو صغير للإمساك بالأجسام وإفلاتها.',
        spec: 'SG90 micro servo with rack/gear linkage',
        specAr: 'سيرفو SG90 مع وصلة تروس متزامنة',
      },
    ],
    assemblySteps: [
      { partIds: ['chassis'], title: 'Lay down the chassis plate', titleAr: 'وضع لوح الهيكل', desc: 'Start with the rigid baseplate elevated on standoffs.', descAr: 'ابدأ بلوح القاعدة الصلب المرتفع على فواصل التثبيت.' },
      { partIds: ['motors'], title: 'Mount four gear motors', titleAr: 'تثبيت المحركات الأربعة', desc: 'Bolt one TT gearbox motor at each corner facing outward.', descAr: 'ثبّت محرك تروس TT في كل زاوية بحيث يتجه المحور للخارج.' },
      { partIds: ['wheels'], title: 'Press on the wheels', titleAr: 'تركيب العجلات', desc: 'Slide 65 mm rubber wheels snugly onto each motor shaft.', descAr: 'ركّب العجلات المطاطية قطر 65 مم بإحكام على محاور المحركات.' },
      { partIds: ['battery'], title: 'Install the 2S battery pack', titleAr: 'تركيب بطارية 2S', desc: 'Secure the 7.4 V Li-ion holder low and centered at the rear.', descAr: 'ثبّت حامل البطارية 7.4 فولت في الخلف وبمستوى منخفض.' },
      { partIds: ['driver'], title: 'Mount the L298N driver', titleAr: 'تركيب درايفر L298N', desc: 'Place the dual H-bridge driver with airflow around its heatsink.', descAr: 'ضع الدرايفر مع ترك مساحة تهوية كافية لمشتت الحرارة.' },
      { partIds: ['controller', 'imu'], title: 'Seat controller & IMU', titleAr: 'تثبيت المتحكم وحساس IMU', desc: 'Mount the controller board and keep the IMU flat along the center axis.', descAr: 'ثبّت لوحة التحكم وضع حساس الميلان أفقياً في منتصف الهيكل.' },
      { partIds: ['sonar'], title: 'Attach HC-SR04 sonar', titleAr: 'تثبيت حساس المسافة', desc: 'Aim both ultrasonic transducers straight ahead on the front bumper.', descAr: 'وجّه المستشعرين للأمام مباشرة على الصدام الأمامي.' },
      { partIds: ['baseServo'], title: 'Fit base servo & turntable', titleAr: 'تركيب سيرفو القاعدة', desc: 'Center the servo at 90° before tightening the rotary horn.', descAr: 'عاير السيرفو عند زاوية 90° قبل شد قرص الدوران.' },
      { partIds: ['shoulderServo'], title: 'Attach shoulder servo', titleAr: 'تركيب سيرفو الكتف', desc: 'Bolt the high-torque shoulder joint onto the turntable yoke.', descAr: 'ثبّت مفصل الكتف عالي العزم على حامل القرص الدوار.' },
      { partIds: ['links', 'elbowServo'], title: 'Add links & elbow servo', titleAr: 'إضافة الوصلات والمرفق', desc: 'Assemble the upper arm bracket, forearm link, and elbow actuator.', descAr: 'اربط وصلة الذراع العلوي والساعد ومشغل المرفق.' },
      { partIds: ['wristServo', 'gripper'], title: 'Mount wrist & gripper', titleAr: 'تثبيت المعصم والمقبض', desc: 'Finish the kinematic chain with the wrist tilt servo and jaws.', descAr: 'أكمل الذراع بتركيب سيرفو المعصم وفكي المقبض.' },
    ],
  },
  {
    id: 'arm6',
    name: '6-Axis Arm',
    nameAr: 'ذراع صناعية 6 محاور',
    title: 'Industrial 6-Axis Articulated Arm',
    titleAr: 'ذراع صناعية مفصلية بـ 6 محاور',
    subtitle: 'First 3 joints position the wrist; last 3 spherical joints orient the tool flange',
    subtitleAr: 'المفاصل الثلاثة الأولى تحدد موضع المعصم والثلاثة الأخيرة تضبط زاوية الأداة',
    note: 'Try the Pick & Place Demo or adjust J1–J6 to inspect reachability and spherical wrist orientation.',
    noteAr: 'جرّب عرض الالتقاط والوضع أو حرك المحاور J1–J6 لفهم حركية المعصم الكروي.',
    sliders: [
      { id: 'j1', label: 'J1 Waist', labelAr: 'J1 الخصر', min: -170, max: 170, step: 1, defaultValue: 0, unit: '°' },
      { id: 'j2', label: 'J2 Shoulder', labelAr: 'J2 الكتف', min: -45, max: 80, step: 1, defaultValue: 12, unit: '°' },
      { id: 'j3', label: 'J3 Elbow', labelAr: 'J3 المرفق', min: -90, max: 75, step: 1, defaultValue: 22, unit: '°' },
      { id: 'j4', label: 'J4 Forearm Roll', labelAr: 'J4 دوران الساعد', min: -180, max: 180, step: 1, defaultValue: 0, unit: '°' },
      { id: 'j5', label: 'J5 Wrist Pitch', labelAr: 'J5 ميل المعصم', min: -100, max: 110, step: 1, defaultValue: 28, unit: '°' },
      { id: 'j6', label: 'J6 Flange Roll', labelAr: 'J6 دوران الأداة', min: -180, max: 180, step: 1, defaultValue: 0, unit: '°' },
      { id: 'grip', label: 'Gripper', labelAr: 'المقبض', min: 0, max: 100, step: 1, defaultValue: 55, unit: '%' },
    ],
    actions: [
      { id: 'demo', label: 'Pick & Place Demo', labelAr: 'عرض التقاط ووضع', primary: true },
      { id: 'home', label: 'Home', labelAr: 'الرئيسي' },
      { id: 'reach', label: 'Reach', labelAr: 'تمدد' },
      { id: 'up', label: 'Point Up', labelAr: 'للأعلى' },
    ],
    parts: [
      { id: 'base', name: 'Pedestal Base', nameAr: 'قاعدة الارتكاز', category: 'Frame', categoryAr: 'الهيكل', fn: 'Heavy anchored pedestal that absorbs all dynamic forces and moments.', fnAr: 'قاعدة ثقيلة مثبتة تتحمل جميع القوى والعزوم الديناميكية.', spec: 'Bolted steel flange with cable ingress', specAr: 'فلنجة فولاذية بمسامير تثبيت ومجرى كابلات' },
      { id: 'j1', name: 'Joint 1 Turret', nameAr: 'مفصل الخصر J1', category: 'Joint', categoryAr: 'مفصل', fn: 'Rotates the entire manipulator around the vertical Z/Y axis.', fnAr: 'يدير الذراع كاملة حول المحور العمودي.', spec: 'Servo motor + absolute encoder + gearbox', specAr: 'محرك سيرفو + إنكودر مطلق + علبة تروس' },
      { id: 'lower', name: 'Lower Arm (J2)', nameAr: 'الذراع السفلي J2', category: 'Link', categoryAr: 'وصلة', fn: 'High-stiffness hollow link carrying the highest bending moment.', fnAr: 'وصلة مجوفة عالية الصلابة تتحمل أعلى عزم انحناء.', spec: 'Cast aluminium rib profile', specAr: 'هيكل ألمنيوم مصبوب مدعّم بأضلاع' },
      { id: 'elbow', name: 'Elbow Housing (J3)', nameAr: 'مفصل المرفق J3', category: 'Joint', categoryAr: 'مفصل', fn: 'Moves the forearm; rear-mounted motor acts as a counterweight.', fnAr: 'يحرك الساعد ويعمل موضع المحرك الخلفي كثقل موازن.', spec: 'Harmonic drive ratio ~50:1 to 100:1', specAr: 'ناقل حركة هارمونيك بنسبة 50:1 إلى 100:1' },
      { id: 'fore', name: 'Forearm Tube (J4)', nameAr: 'الساعد الدوار J4', category: 'Link', categoryAr: 'وصلة', fn: 'Rolls along its own axis and houses wrist actuation cables.', fnAr: 'يدور حول محوره الطولي ويحتضن كابلات المعصم.', spec: 'Low-inertia aluminium tube', specAr: 'أنبوب ألمنيوم خفيف القصور الذاتي' },
      { id: 'wrist', name: 'Spherical Wrist (J5/J6)', nameAr: 'المعصم الكروي', category: 'Joint', categoryAr: 'مفصل', fn: 'Intersecting axes allow closed-form inverse kinematics.', fnAr: 'تقاطع المحاور يسهل حساب الكينماتيكا العكسية بدقة.', spec: 'ISO 9409-1 bolt pattern flange', specAr: 'فلنجة تثبيت قياسية ISO 9409-1' },
      { id: 'tool', name: 'Parallel Gripper', nameAr: 'مقبض متوازي', category: 'End Effector', categoryAr: 'أداة النهاية', fn: 'Swappable pneumatic or electric jaws for pick-and-place work.', fnAr: 'فكان متوازيان قابلان للتبديل لمهام المناولة الدقيقة.', spec: 'Quick-change tool flange', specAr: 'فلنجة تغيير سريع للأداة' },
    ],
    assemblySteps: [
      { partIds: ['base'], title: 'Anchor pedestal base', titleAr: 'تثبيت قاعدة الارتكاز', desc: 'Bolt the pedestal flush onto the test floor.', descAr: 'ثبّت القاعدة بإحكام على أرضية الاختبار.' },
      { partIds: ['j1'], title: 'Install J1 waist turret', titleAr: 'تركيب مفصل الخصر', desc: 'Add the slewing ring and vertical rotation actuator.', descAr: 'ركّب حلقة الدوران ومحرك المحور الرأسي.' },
      { partIds: ['lower'], title: 'Mount lower arm link', titleAr: 'تثبيت الذراع السفلي', desc: 'Attach the J2 structural arm casting to the shoulder.', descAr: 'اربط وصلة الذراع السفلي بمحور الكتف.' },
      { partIds: ['elbow'], title: 'Install elbow harmonic drive', titleAr: 'تركيب مفصل المرفق', desc: 'Join the elbow motor housing and counterweight rear.', descAr: 'ركّب وحدة المرفق ذات الثقل الموازن.' },
      { partIds: ['fore'], title: 'Fit forearm roll tube', titleAr: 'تركيب الساعد الدوار', desc: 'Add the J4 roll axis tube carrying internal cabling.', descAr: 'أضف محور دوران الساعد وكابلاته الداخلية.' },
      { partIds: ['wrist', 'tool'], title: 'Attach wrist & gripper', titleAr: 'تثبيت المعصم والمقبض', desc: 'Complete the 6-DOF manipulator with tool flange and jaws.', descAr: 'أكمل الذراع ذات الـ 6 درجات حرية بالمقبض.' },
    ],
  },
  {
    id: 'dog',
    name: 'Robot Dog',
    nameAr: 'روبوت رباعي الأرجل',
    title: 'Quadruped Robot (12 Actuators)',
    titleAr: 'روبوت رباعي الأرجل بـ 12 محركاً',
    subtitle: 'Diagonal trot gait keeps two opposite feet planted while the other pair swings',
    subtitleAr: 'مشية الخبب القطرية تثبّت قدمين متقابلتين بينما تتحرك الأخريان للأمام',
    note: 'Switch between Trot, Stand, Sit, and Wave while adjusting gait speed and body height.',
    noteAr: 'بدّل بين المشي والوقوف والجلوس والتلويح مع التحكم بسرعة المشية وارتفاع الجسم.',
    sliders: [
      { id: 'speed', label: 'Gait Speed', labelAr: 'سرعة المشية', min: 0.3, max: 2.2, step: 0.1, defaultValue: 1.0, unit: '×' },
      { id: 'height', label: 'Body Height', labelAr: 'ارتفاع الجسم', min: 0, max: 1, step: 0.05, defaultValue: 0.55, unit: '' },
    ],
    actions: [
      { id: 'walk', label: 'Trot Gait', labelAr: 'مشي (خبب)', primary: true },
      { id: 'stand', label: 'Stand', labelAr: 'وقوف' },
      { id: 'sit', label: 'Sit', labelAr: 'جلوس' },
      { id: 'wave', label: 'Wave', labelAr: 'تلويح' },
    ],
    parts: [
      { id: 'body', name: 'Core Chassis', nameAr: 'الهيكل الرئيسي', category: 'Frame', categoryAr: 'الهيكل', fn: 'Stiff frame housing power distribution, compute, and four hip mounts.', fnAr: 'هيكل صلب يضم الطاقة والمعالج ومثبتات الأرجل الأربعة.', spec: 'Carbon/aluminium composite shell', specAr: 'هيكل مركب من الكربون والألمنيوم' },
      { id: 'battery', name: 'Swappable Belly Pack', nameAr: 'بطارية سفلية قابلة للتبديل', category: 'Power', categoryAr: 'الطاقة', fn: 'Delivers burst currents for jumping and dynamic balancing.', fnAr: 'توفر تيارات ذروة عالية للموازنة والقفز.', spec: 'High-discharge 6S LiPo pack', specAr: 'بطارية 6S LiPo عالية التفريغ' },
      { id: 'lidar', name: '3D Lidar Dome', nameAr: 'رادار ليزري Lidar', category: 'Sense', categoryAr: 'الاستشعار', fn: 'Spins a laser rangefinder to build real-time 3D maps for SLAM.', fnAr: 'يدير ليزر قياس المسافة لبناء خرائط ثلاثية الأبعاد SLAM.', spec: '360° Time-of-Flight scanning', specAr: 'مسح ليزري 360° بقياس زمن الطيران' },
      { id: 'camera', name: 'Stereo Depth Camera', nameAr: 'كاميرا عمق مزدوجة', category: 'Sense', categoryAr: 'الاستشعار', fn: 'Compares twin lenses to perceive stairs, edges, and obstacles.', fnAr: 'تقارن صورتين لاكتشاف السلالم والحواف والعوائق.', spec: 'Dual global-shutter optical pair', specAr: 'عدستان متزامنتان لقياس العمق' },
      { id: 'hips', name: 'Hip Ab/Ad Motors ×4', nameAr: 'محركات الورك ×4', category: 'Actuator', categoryAr: 'مشغل', fn: 'Swings each leg sideways for turning and lateral stability.', fnAr: 'تحرك كل ساق جانبياً للدوران وحفظ التوازن.', spec: 'Quasi-direct-drive BLDC + planetary', specAr: 'محرك BLDC شبه مباشر مع تروس كوكبية' },
      { id: 'legs', name: 'Thighs, Knees & Shins', nameAr: 'الأفخاذ والركب والسيقان', category: 'Link', categoryAr: 'وصلة', fn: 'Low-inertia legs keep heavy actuators near the hip axis.', fnAr: 'أرجل خفيفة تبقي كتلة المحركات قريبة من الجسم.', spec: 'Belt/linkage knee transmission', specAr: 'نقل حركة للركبة عبر سير أو ذراع ربط' },
    ],
    assemblySteps: [
      { partIds: ['body'], title: 'Prepare core chassis', titleAr: 'تجهيز الهيكل الرئيسي', desc: 'Start with the central load-bearing torso.', descAr: 'ابدأ بالجسم المركزي الحامل لجميع الوحدات.' },
      { partIds: ['battery'], title: 'Lock belly battery', titleAr: 'تثبيت البطارية السفلية', desc: 'Seat the low-CG pack underneath the torso.', descAr: 'ثبّت البطارية أسفل الجسم لخفض مركز الثقل.' },
      { partIds: ['hips'], title: 'Bolt four hip modules', titleAr: 'تركيب محركات الورك', desc: 'Mount two front and two rear hip actuators.', descAr: 'ركّب مشغلي الورك الأماميين والخلفيين.' },
      { partIds: ['legs'], title: 'Attach articulated legs', titleAr: 'تركيب الأرجل المفصلية', desc: 'Install upper thighs, knee joints, shins, and rubber feet.', descAr: 'ركّب الأفخاذ والركب والسيقان والقدمين المطاطيتين.' },
      { partIds: ['lidar', 'camera'], title: 'Mount Lidar & depth camera', titleAr: 'تثبيت Lidar والكاميرا', desc: 'Fit top navigation sensors for perception and SLAM.', descAr: 'أضف حساسات الملاحة والرؤية العلوية.' },
    ],
  },
  {
    id: 'drone',
    name: 'Quadcopter',
    nameAr: 'طائرة درون رباعية',
    title: '5-Inch X-Frame Quadcopter',
    titleAr: 'درون رباعية المراوح بإطار X',
    subtitle: 'Two CW and two CCW brushless motors cancel net frame reaction torque',
    subtitleAr: 'مروحتان مع عقارب الساعة واثنتان عكسها لإلغاء عزم الدوران المعاكس',
    note: 'Arm the motors and switch to Hover to observe pitch/roll response and opposite propeller rotation.',
    noteAr: 'فعّل المحركات واضغط على تحويم لمراقبة استجابة الميلان ودوران المراوح المتعاكس.',
    sliders: [
      { id: 'throttle', label: 'Throttle', labelAr: 'قوة الدفع', min: 0, max: 100, step: 1, defaultValue: 55, unit: '%' },
      { id: 'pitch', label: 'Pitch Tilt', labelAr: 'ميل أمام/خلف', min: -30, max: 30, step: 1, defaultValue: 0, unit: '°' },
      { id: 'roll', label: 'Roll Tilt', labelAr: 'ميل يمين/يسار', min: -30, max: 30, step: 1, defaultValue: 0, unit: '°' },
    ],
    actions: [
      { id: 'hover', label: 'Hover', labelAr: 'تحويم', primary: true },
      { id: 'arm', label: 'Arm Idle', labelAr: 'تشغيل هادئ' },
      { id: 'land', label: 'Disarm / Land', labelAr: 'هبوط وإيقاف' },
    ],
    parts: [
      { id: 'frame', name: 'Carbon X-Frame', nameAr: 'إطار كربون X', category: 'Frame', categoryAr: 'الهيكل', fn: 'Rigid lightweight arms minimize vibration seen by the gyro.', fnAr: 'أذرع خفيفة وصلبة تقلل الاهتزازات التي يقرأها الجيروسكوب.', spec: '3–5 mm twill carbon fiber plate', specAr: 'ألياف كربون بسماكة 3 إلى 5 مم' },
      { id: 'motors', name: 'Brushless Motors ×4', nameAr: 'محركات بدون فرش ×4', category: 'Actuator', categoryAr: 'مشغل', fn: 'High-KV outrunner motors spin props directly with high power density.', fnAr: 'محركات سريعة تدير المراوح مباشرة بكفاءة وقدرة عالية.', spec: '2207 / 2306 outrunner BLDC', specAr: 'محركات BLDC مقاس 2207 أو 2306' },
      { id: 'props', name: 'CW/CCW Propellers ×4', nameAr: 'مراوح CW/CCW ×4', category: 'Actuator', categoryAr: 'مشغل', fn: 'Diagonal matching pairs spin opposite directions to cancel yaw torque.', fnAr: 'تدور كل مروحتين متقابلتين بعكس الأخريين لمعادلة عزم الدوران.', spec: '5×4.5×3 tri-blade polycarbonate', specAr: 'ثلاثية الشفرات بقياس 5 إنش' },
      { id: 'stack', name: 'FC + 4-in-1 ESC Stack', nameAr: 'متحكم الطيران وESC', category: 'Brain', categoryAr: 'المتحكم', fn: 'PID gyro loop runs thousands of times per second to command ESC phases.', fnAr: 'حلقة PID سريعة تضبط سرعة كل محرك آلاف المرات بالثانية.', spec: 'STM32 F7/H7 + DShot600 ESC', specAr: 'معالج STM32 مع درايفر DShot600' },
      { id: 'battery', name: '4S / 6S LiPo Pack', nameAr: 'بطارية LiPo علوية', category: 'Power', categoryAr: 'الطاقة', fn: 'Delivers high-C discharge burst power to all four ESC channels.', fnAr: 'توفر تيار تفريغ عالٍ لقنوات المحركات الأربع.', spec: '14.8 V (4S) or 22.2 V (6S), 100C', specAr: 'جهد 14.8 فولت أو 22.2 فولت' },
      { id: 'fpv', name: 'FPV Camera & GPS Mast', nameAr: 'كاميرا FPV وهوائي GPS', category: 'Sense', categoryAr: 'الاستشعار', fn: 'Uptilted camera views forward motion while GPS enables return-to-home.', fnAr: 'كاميرا مائلة للأمام وهوائي GPS لميزة العودة للقاعدة.', spec: 'Wide FOV lens + GNSS ceramic patch', specAr: 'عدسة واسعة + وحدة ملاحة GNSS' },
    ],
    assemblySteps: [
      { partIds: ['frame'], title: 'Lay out X carbon frame', titleAr: 'تجهيز إطار الكربون X', desc: 'Assemble the lower plates and four diagonal arms.', descAr: 'اربط الصفائح السفلية والأذرع الأربعة.' },
      { partIds: ['stack'], title: 'Mount FC & ESC stack', titleAr: 'تثبيت وحدة التحكم وESC', desc: 'Soft-mount the flight controller on silicone grommets.', descAr: 'ثبّت المتحكم على فواصل سيليكون ماصة للاهتزاز.' },
      { partIds: ['motors'], title: 'Bolt four brushless motors', titleAr: 'تركيب المحركات الأربعة', desc: 'Install one outrunner at the tip of each arm.', descAr: 'ثبّت محركاً بدون فرش على طرف كل ذراع.' },
      { partIds: ['props'], title: 'Fit CW & CCW propellers', titleAr: 'تركيب المراوح المتعاكسة', desc: 'Match CW and CCW blade pitch strictly to motor direction.', descAr: 'طابق اتجاه شفرات المراوح بدقة مع دوران كل محرك.' },
      { partIds: ['battery', 'fpv'], title: 'Strap LiPo & FPV pod', titleAr: 'تثبيت البطارية والكاميرا', desc: 'Center the top LiPo pack and secure the GPS mast.', descAr: 'وسطّن البطارية وثبّت كاميرا FPV وهوائي GPS.' },
    ],
  },
];

export const LAB_SCRIPT_PRESETS: Array<{ id: string; label: string; labelAr: string; code: string }> = [
  {
    id: 'wave',
    label: 'Wave Hello',
    labelAr: 'تلويح ترحيبي',
    code: `// Wave hello on the 3D rover arm
base(90)
shoulder(65)
elbow(75)
repeat(3) {
  wrist(55)
  wait(320)
  wrist(130)
  wait(320)
}
wrist(95)
print("wave complete")`,
  },
  {
    id: 'pick',
    label: 'Pick & Place',
    labelAr: 'التقاط ووضع',
    code: `// Pick and place sequence
grip(open)
base(55)
shoulder(110)
elbow(90)
wait(350)
grip(close)
shoulder(60)
base(130)
shoulder(105)
wait(300)
grip(open)
home()`,
  },
  {
    id: 'patrol',
    label: 'Patrol Square',
    labelAr: 'دورية مربعة',
    code: `// Drive a square patrol
repeat(4) {
  drive(forward, 900)
  turn(right, 520)
}
print("patrol finished")`,
  },
  {
    id: 'scan',
    label: 'Sensor Scan',
    labelAr: 'مسح بالحساس',
    code: `// Sweep ultrasonic turret
base(35)
print(distance())
wait(300)
base(90)
print(distance())
wait(300)
base(145)
print(distance())
home()`,
  },
];

export const ARDUINO_CPP_PRESETS: Array<{ id: string; label: string; code: string; demoScript: string }> = [
  {
    id: 'servo',
    label: 'Servo Sweep',
    demoScript: `base(30)\nwait(350)\nbase(150)\nwait(350)\nbase(90)`,
    code: `#include <Servo.h>
Servo baseServo;   // signal pin D9

void setup() {
  baseServo.attach(9);
}

void loop() {
  for (int a = 30; a <= 150; a++) {
    baseServo.write(a);
    delay(15);
  }
  for (int a = 150; a >= 30; a--) {
    baseServo.write(a);
    delay(15);
  }
}`,
  },
  {
    id: 'sonar',
    label: 'HC-SR04 Distance',
    demoScript: `print(distance())\nbase(60)\nwait(250)\nprint(distance())\nhome()`,
    code: `const int TRIG = 10;
const int ECHO = 11;

void setup() {
  Serial.begin(9600);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
}

void loop() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);

  long us = pulseIn(ECHO, HIGH);
  float cm = us * 0.0343 / 2.0;
  Serial.println(cm);
  delay(100);
}`,
  },
  {
    id: 'l298n',
    label: 'L298N Drive Forward',
    demoScript: `drive(forward, 1000)\nturn(left, 500)\ndrive(back, 600)`,
    code: `const int ENA = 3;  // PWM speed
const int IN1 = 5;  // direction A
const int IN2 = 6;  // direction B

void setup() {
  pinMode(ENA, OUTPUT);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
}

void loop() {
  digitalWrite(IN1, HIGH);
  digitalWrite(IN2, LOW);
  analogWrite(ENA, 180);  // 0..255
  delay(1500);
  analogWrite(ENA, 0);
  delay(800);
}`,
  },
];


