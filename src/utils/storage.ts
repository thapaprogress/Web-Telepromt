import type {
  CueBullet,
  InterviewCueCard,
  KeyBindings,
  PrompterSettings,
  ScriptItem,
  ScriptSnapshot,
  StarTag,
  StorageSchema,
} from '../types/teleprompter';

const STORAGE_KEY = 'cueglass_teleprompter_studio_v1';
const SCHEMA_VERSION = 3;

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  togglePlay: 'Space',
  speedUp: 'ArrowUp',
  speedDown: 'ArrowDown',
  nudgeBack: 'ArrowLeft',
  nudgeForward: 'ArrowRight',
  resetTop: 'KeyR',
  toggleMirrorH: 'KeyM',
  toggleVoiceSync: 'KeyV',
  toggleFullscreen: 'KeyF',
};

export const DEFAULT_SETTINGS: PrompterSettings = {
  wpm: 145,
  fontSize: 64,
  lineHeight: 1.5,
  horizontalMargin: 16,
  fontFamily: 'sans',
  textColor: '#FFFFFF',
  eyelineStyle: 'band',
  eyelinePosition: 32,
  edgeFade: true,
  mirrorH: false,
  mirrorV: false,
  countdownSeconds: 3,
  countdownBeep: true,
  voiceLanguage: 'en-US',
  voiceEngineProvider: 'auto',
  showCameraMonitor: false,
  honorPauseCues: true,
  voiceHybridCruise: true,
  autoRecordOnRoll: false,
  cameraDockPosition: 'top-center',
  cameraOpacity: 95,
  overlayOpacity: 88,
  overlayViewMode: 'bullets',
  overlayWebcamPreset: 'top-center',
  stealthCaptureProtection: true,
  stealthHideTaskbar: true,
  autoDisableCameraInZoom: true,
};

export const SAMPLE_INTERVIEW_CARDS: InterviewCueCard[] = [
  {
    id: 'card_intro_pitch',
    question: 'Tell me about yourself',
    category: 'Intro',
    keywords: ['intro', 'background', 'about', 'pitch', 'summary', 'experience'],
    updatedAt: 1735689600000,
    bullets: [
      {
        id: 'b_intro_1',
        tag: 'Key Point',
        text: 'Present: Senior product-focused engineer building low-latency web & desktop systems for 6+ years.',
      },
      {
        id: 'b_intro_2',
        tag: 'Action',
        text: 'Highlight: Led platform reliability overhaul cutting p95 latency by 48% and onboarding 40K daily users.',
      },
      {
        id: 'b_intro_3',
        tag: 'Result',
        text: 'Why here: Excited by this role’s scale, customer ownership, and direct impact on core product velocity.',
      },
    ],
    fullScript: `I’m a senior engineer focused on building fast, reliable web and desktop software over the past six years.

Most recently, I led the core frontend and systems architecture for our real-time workspace platform, where we cut p95 latency by 48 percent and scaled smoothly past forty thousand daily active users.

[PAUSE 1s]

What draws me to your team is the chance to combine hands-on architecture with close customer iteration on a product where responsiveness truly matters.`,
  },
  {
    id: 'card_conflict_star',
    question: 'Disagreement or conflict with a teammate',
    category: 'Behavioral',
    keywords: ['conflict', 'disagree', 'leadership', 'pushback', 'stakeholder', 'star'],
    updatedAt: 1735689650000,
    bullets: [
      {
        id: 'b_conf_1',
        tag: 'Situation',
        text: 'Launch week: Product wanted a full rewrite before Q4; backend lead warned of migration risk.',
      },
      {
        id: 'b_conf_2',
        tag: 'Task',
        text: 'Align both teams within 48 hours without slipping our enterprise client deadline.',
      },
      {
        id: 'b_conf_3',
        tag: 'Action',
        text: 'Ran a 30-min data review comparing failure modes; proposed a feature-flagged strangler rollout.',
      },
      {
        id: 'b_conf_4',
        tag: 'Result',
        text: 'Shipped on schedule with zero downtime; backend lead adopted the phased checklist for future releases.',
      },
    ],
    fullScript: `During a major Q4 enterprise launch, product leadership pushed for a full dashboard rewrite while our backend lead raised serious data-migration risks.

Instead of debating opinions in Slack, I scheduled a focused thirty-minute working session with both sides and laid out the concrete rollout risks against our launch date.

I proposed a feature-flagged phased migration that delivered the high-impact user flows immediately while keeping legacy writes safe behind a fallback switch.

We hit the launch window with zero customer incidents, and that phased checklist became our standard team playbook.`,
  },
  {
    id: 'card_system_design',
    question: 'System design framework',
    category: 'Technical',
    keywords: ['architecture', 'design', 'scale', 'latency', 'database', 'cache', 'api'],
    updatedAt: 1735689700000,
    bullets: [
      {
        id: 'b_sys_1',
        tag: 'Situation',
        text: 'Clarify scope first: Functional goals, DAU / QPS estimates, read-vs-write ratio, and SLA targets.',
      },
      {
        id: 'b_sys_2',
        tag: 'Task',
        text: 'Define API contracts and core data model before picking storage engines.',
      },
      {
        id: 'b_sys_3',
        tag: 'Action',
        text: 'Draw happy path end-to-end, then bottleneck-hunt: caching, sharding, queues, rate limiting.',
      },
      {
        id: 'b_sys_4',
        tag: 'Result',
        text: 'Close with observability: p99 latency alerts, graceful degradation, and cost trade-offs.',
      },
    ],
    fullScript: `Before jumping into boxes and arrows, let’s clarify the core functional requirements and target scale—specifically expected read-to-write ratio, peak throughput, and acceptable latency.

Next, I’ll sketch the core API endpoints and data schema, walk through the happy path from client to storage, and then address bottlenecks with targeted caching, async queues, and backpressure.

Finally, we can cover failure recovery, metrics, and operational trade-offs.`,
  },
  {
    id: 'card_salary_questions',
    question: 'Compensation & questions for interviewer',
    category: 'Closing',
    keywords: ['salary', 'comp', 'compensation', 'questions', 'ask', 'closing', 'culture'],
    updatedAt: 1735689750000,
    bullets: [
      {
        id: 'b_close_1',
        tag: 'Key Point',
        text: 'Comp anchor: Focus on total compensation & market band for this level; ask for the role’s budgeted range first.',
      },
      {
        id: 'b_close_2',
        tag: 'Key Point',
        text: 'Ask #1: What separates a good hire from an exceptional one in the first 90 days here?',
      },
      {
        id: 'b_close_3',
        tag: 'Key Point',
        text: 'Ask #2: What is the biggest technical or product bottleneck the team is tackling this quarter?',
      },
    ],
    fullScript: `I’m primarily looking for the right scope and team fit, and I’m targeting competitive total compensation aligned with the market band for this level—could you share the budgeted range for the role?

[PAUSE 1s]

For my questions: what separates someone who succeeds from someone who truly excels in their first ninety days on your team?`,
  },
];

export const SAMPLE_SCRIPTS: ScriptItem[] = [
  {
    id: 'sample_sus_phd_defense',
    title: 'SUS Ph.D. Defense (29 Slides · 20 Min)',
    folder: 'Ph.D. Defense',
    createdAt: 1735689500000,
    updatedAt: 1735689500000,
    snapshots: [],
    content: `SLIDE 1

Namaste and Good morning, Professors. Shitsurei itashimasu.
My name is Progress Jung Thapa, from Nepal.
To give you a quick background, I completed my Master's in Data Science from MBUST under the supervision of Prof. Gautam.
Today, I am here to present my PhD proposal.
But before I show you the technical details, the literature gaps, and the architecture, I want to share the personal motivation behind this project.


SLIDE 2

You see, we are trying to solve a generational, recurring challenge: monkey intrusion in farmland.
This isn't just a modern problem—it has been passed down from generation to generation, where people use whatever tools they have available.
Monkey intrusion causes a massive 40 to 45 percent crop loss in the mid-hill region of Nepal, and similar issues happen in aging rural Japan.
In fact, the Nepal Forest Office recently announced they are hiring 20 people just for manual guarding.
I wanted to change this. So, let me show you what I built during my Master's to solve this.


SLIDE 3

During my Master's, I built a system called 'Sentinel' on a Raspberry Pi 5.
It runs YOLOv8n with INT8 quantization at 54.8 milliseconds, achieving 91.7 percent mAP, and combines Pose features with ResNet18-LSTM, using an HSMM, a Hidden Semi-Markov Model, as a smoother.
In practice, the camera sees the monkey, detects it, analyzes its behavior, predicts what it will do, and sends an alert.
Under the hood, 40 percent of the decision comes behavior probability, and 60 percent comes from visual probability—feeding into a fusion model that outputs a Risk Score. We also studied commercial ultrasonic repellers at 115 decibels and 4 Watts, published in IEEE ICTP 2026.
Now, let's look at how Sentinel performed in real field tests.


SLIDE 4

Here is my measured Master's validation. As we see in the chart here:
The fusion model raised accuracy from 71.2 percent to 82.9 percent in the first chart, and the HSMM cut label jitter by 86.6 percent over 672 hours in the second one.
However, while running this, I hit four walls:
First, I had only 10 aggression clips, requiring 50 hours of manual labeling.
Second, my fusion used fixed 60/40 weights, failing in fog and night.
Third, I only had open-loop Slack alerts with static sirens, which monkeys habituate to in 4.3 nights.
And fourth, it was only single-node testing.
Then I understood that solving all these limitations required a whole new framework.
To design that framework, I went to the literature to find the exact research gaps.


SLIDE 5

When I conducted a detailed literature review in modeling and self-supervised learning, I found clear gaps.
First, Prof. Gautam's 2021 IEEE GCCE Markov model lacked a boredom state—we can add habituation state h-t.
Second, Sensoy's 2018 Evidential Deep Learning was never fused across RGB, Thermal, and Audio for fog dropout.
Third, Ames's 2019 Control Barrier Function, CBF, was never applied to wildlife panic limits.
And fourth, in my Master's ICTP 2026 work and in I-JEPA and Tent TTA, physics-safe tri-modal self-supervised learning was missing—we only had manual labeling.
Next, I checked the literature in control and distributed hardware.


SLIDE 6

Crucially, there are also gaps in control and hardware.
Blumstein (2016) documented habituation ecologically, without an online mathematical controller.
Agrawal's Thompson Sampling assumes stationary rewards, and Altman's CMDP plus Schulman's PPO were never coupled with troop social contagion or a welfare budget.
On hardware, McMahan's FedAvg needs 93.5 megabytes—taking 130 hours at 200 bytes per second, which violates Japan's ARIB STD-T108 920 megahertz 10 percent duty law. Hu's LoRA and Prof. Gautam's Tensai Gothalo solar router have not yet been combined into an event-triggered 5-node mesh.
Putting my Master's walls and these literature gaps together gives us one continuous story.


SLIDE 7

These literature reviews gave me the interconnection map from my Master's field limitations directly to four PhD pillars.
As you can see in the figure, it is divided into 4 Pillars: green badges mark my measured Master's work, and amber badges mark the falsifiable PhD hypotheses we will discuss next.
This brings me directly to my Problem Statement and Main Research Question.


SLIDE 8

So, let me begin my PhD proposal. My main goal is to address these limitations.
The central question I am asking is:
"How can an Adaptive Cyber-Physical Framework be designed in order to mitigate human-wildlife conflicts under uncertain and dynamically changing environmental and wildlife behavioral conditions?"
Here, we map three parts: "Uncertain Environment" (fog and seasons), "Dynamic Wildlife Behavior" (habituation), and "Adaptive CPS Design" (5-node mesh).
To tackle this massive question, I broke it into four specific sub-questions: RQ1 to RQ4.


SLIDE 9

To tackle this main question, I subdivided the problem into four Research Questions—RQ1 through RQ4—mapped one-to-one to Gaps 1 through 4, and targeting three focused papers over three years.
Before diving into each RQ, let me define what ACPF means.


SLIDE 10

Let me introduce ACPF—the Adaptive Cyber-Physical Framework.
ACPF is made of 5 elements:
P is the Physical Process: Nagano orchard, macaques, and terrain.
S is the Sensing Layer: RGB, Thermal, and Audio.
Z-S-S-L is the Representation Layer: Self-Supervised Learning.
C-opt is the Control Layer: Constrained Markov Decision Process plus CBF.
And N-mesh is the Communication Layer: 920 megahertz LoRA Mesh.
They work together across three nested loops—Belief Loop U1, SSL Loop U2, and Policy Loop U3—making a self-improving closed-loop model.
Now let's look at the complete ACPF scientific architecture.


SLIDE 11

This slide shows the ACPF Scientific Architecture, pointing out exactly where RQ1, RQ2, RQ3, and RQ4 are addressed and what we are doing in each module—while anchoring everything in my Master's Sentinel pipeline at the bottom layer.
Let's trace how this architecture runs step-by-step in real time.


SLIDE 12

In this figure, we see that runtime follows a 6-stage scientific closed loop, showing where each Research Question gets addressed:
Tri-modal sensing enters Evidential Fusion, then Wildlife-JEPA, then HA-POMDP Belief, then Safe CMDP plus Zero-Harm CBF, and finally LoRA actuation—closing right back on the observable animal response.
Now let's dive into Pillar 1, which starts with RQ1.


SLIDE 13

Let's dive into Pillar 1, which answers RQ1 with three equations:
First, the HA-POMDP adds habituation h-t—observed via retreat latency tau and flight initiation distance, FID—to restore Markovity.
Second is Evidential uncertainty u-m, where in fog (u-R-G-B equals 0.92), we shift trust away from blinded RGB to Thermal and Audio, holding 0.86 accuracy.
Third is the Zero-Harm CBF, which caps deterrence at SPL 85 decibels or less, 20 percent duty or less, and blocks panic near Nagano roads and cliffs.
Here is the scientific workflow showing how Pillar 1 executes.


SLIDE 14

This slide shows the scientific architecture of Pillar 1 in detail: tri-modal inputs enter Evidential Fusion, update the HA-POMDP belief, and pass through the Zero-Harm CBF gate, with every variable mathematically defined.
And here is the fog performance curve and motivation for Paper 1.


SLIDE 15

The figure here shows something striking: a fixed 60/40 model collapses to 0.35 in dense fog, while Evidential Fusion holds at 0.86.
This is my main motive for Paper 1 in Year 1—solving the limitations of Gautam 2021, Sensoy 2018, and Ames 2019.
Moving on to Pillar 2 and Research Question 2.


SLIDE 16

Moving on to Pillar 2. RQ2 asks: "Can physics-consistent self-supervised learning plus online edge adaptation achieve supervised accuracy on rare behaviors at 10 percent or fewer labels and transfer across sites?"
First, Wildlife-JEPA predicts future animal motion in latent space instead of wasting capacity on swaying leaves.
Second, Tri-Modal InfoNCE aligns RGB, Thermal, and Audio without harmful flips, preserving Direction of Arrival.
And third, Edge Tent TTA updates LayerNorm on Raspberry Pi 5 during Nagano snow and fog.
Let's see the step-by-step schematic for Pillar 2.


SLIDE 17

In this scientific schematic, we see the pipeline working with mathematics:
In the first box, 5 hours of labels plus 672 hours of unlabelled streams flow into Wildlife-JEPA, then Tri-Modal InfoNCE, and finally confidence-gated Edge Tent TTA for Nepal-to-Nagano transfer.
And here is our label-efficiency curve for Paper 2.


SLIDE 18

In this slide, paired with Edge TTA, it learns rare pre-raid behaviors while cutting manual labeling by 90 percent.
Our hypothesis curve predicts cutting annotation from 50 hours down to 5 hours, achieving at least 80 percent cross-site transfer—and this is my motivation for Paper 2 in Year 2, extending I-JEPA and Tent.
Now, moving to Pillar 3, how we stop animal habituation.


SLIDE 19

Now, moving to Pillar 3, which is RQ3: "Can a habituation-aware constrained policy delay deterrent failure while respecting a hard animal-welfare budget?"
Standard bandits burn out the loudest siren in 3.5 nights because monkeys habituate quickly to a repeated cue.
To solve this, Contextual Thompson Sampling plus Safe CMDP rotates stimuli using h-t, extending longevity to 9.40 nights—2.2 times longer—while dual lambda-star tracks the shadow price of animal welfare, meaning apples saved per unit of animal stress.
Here is the control workflow diagram for Pillar 3.


SLIDE 20

This schematic shows the workflow in detail, where belief b-t and habituation h-t drive Thompson Sampling and Safe CMDP inside the Zero-Harm CBF gate, with exact mathematical expressions.
And here is the longevity curve driving Paper 3.


SLIDE 21

In this figure, we see naive bandits drop fastest at 3.5 nights, fixed sirens at 4.27 nights, while our Safe CMDP reaches 9.40 nights.
This gives my third motivation—to publish Paper 3 in Year 3, extending Agrawal's Thompson Sampling and Altman's CMDP into a calibrated habituation Digital Twin.
Finally, let's look at Pillar 4: our distributed edge hardware.


SLIDE 22

Finally, we arrive at RQ4: "Can all three loops close on a 5-node Nagano mesh at 2 Watts or less per node, 200 bytes per second LoRa under ARIB STD-T108, and 2.5 seconds or less warning lead?"
Our Raspberry Pi 5 INT8 loop closes in 186.8 milliseconds—13.4 times faster than 2.5 seconds—Rank-4 LoRA compresses sync to 0.14 megabytes, taking 11.7 minutes airtime versus 130 hours for FedAvg, and 32 Watt solar plus 180 Watt-hour lithium-iron-phosphate batteries power 3 snowy Nagano winter days.
Let's see the hardware and networking schematic for Pillar 4.


SLIDE 23

This figure shows the detailed mathematics and workflow of our ACPF networking layer—how 5 solar nodes coordinate in real time under Japan's 920 megahertz ARIB STD-T108 law.
Now, how do we validate the entire system safely in 3 stages?


SLIDE 24

For scientific validation, I have three stages:
Stage 1: Building our Digital Twin Agent-Based Model alongside Suwa University animal ethics committee and Chino municipal permits.
Stage 2: Running 5-node Hardware-in-the-Loop dropout tests from 0 to 40 percent, and 1-node kill tests achieving HOTA tracking score of 0.62 or higher.
Stage 3: Testing in the real Nagano orchard across Seasons 1 and 2 with 5 random seeds and paired bootstrap confidence intervals.
To keep my research honest, every pillar also has pre-registered falsifiers.


SLIDE 25

To make my thesis scientifically disciplined, every pillar has an explicit falsifier and a publishable fallback.
That is the most important safeguard of my PhD thesis that I need to stay consciously aware of every year—even if a field hypothesis is falsified on calibration error, n-fifty longevity, Macro-F1, or HOTA tracking score, we still produce a rigorous, publishable IEEE or Elsevier paper.
Now let's look at my 36-month, 12-quarter execution roadmap.


SLIDE 26

This is my overall 36-month timeline from April 2027 to March 2030:
Year 1: Deliver HA-POMDP plus CBF theory, Digital Twin, Season 1 data, and Paper 1.
Year 2: Deliver Wildlife-JEPA SSL, Nepal-to-Nagano transfer, and Paper 2.
Year 3: Run Season 2 closed-loop field trials, Paper 3, and the PhD Dissertation Defense.
Here are the key reference papers supporting each part of this work.


SLIDE 27

Slide 27 consolidates all 7 reference groups behind our ACPF model:
My M.Sc. Sentinel baseline [1], Prof. Gautam's SUS lab lineage [2], ecology, evidential uncertainty, and CBF safety for Paper 1 [3 and 4], latent SSL and TTA for Paper 2 [5], and anti-habituation CMDP plus 920 megahertz LoRA for Paper 3 [6 and 7].
To wrap up, I built an interactive mind-map for our Q&A.


SLIDE 28

This is the overall interactive mind-map of the ACPF system—showing every component, formula, and workflow at a glance. During Q&A, I can click any node to jump straight back to any slide you want to examine.
And finally, here are our scope guardrails and closing summary.


SLIDE 29

In closing, strict scope guardrails—no UAVs and no multi-species expansion—keep us on schedule for 36 months.
I bring a 672-hour proven Master's system, clear literature alignment, and a falsifiable 4-pillar ACPF plan.
My work moves the field from manual guarding—Nepal's 40 to 45 percent crop loss and 20 watchers—to proactive, ethical wildlife deterrence in Nagano, balancing crop protection with animal welfare.
I would like to sincerely thank Prof. Gautam, the faculty at Suwa University of Science, and my collaborators.
Thank you so much, Professors, for your time and attention. Shitsurei itashimasu. I am now open to your questions.

[SMILE / BREATHE]
`,
  },
  {
    id: 'sample_yt_tech_review',
    title: 'YouTube Tech Review Intro',
    folder: 'YouTube',
    createdAt: 1735689600000,
    updatedAt: 1735689600000,
    snapshots: [],
    content: `# Cold Open Hook
[CAMERA A] <smile>
HOST: Most creators spend thousands on lenses and lighting, yet completely overlook the single piece of glass sitting right in front of their camera.

[PAUSE 2s]

For the past ==30 days==, I shot every single A-roll take through a 70/30 optical beam-splitter rig to see if a real broadcast teleprompter actually makes you sound ==more natural== — or turns you into a news anchor robot.

# The Core Problem
[B-ROLL: Studio desk overhead shot]
Here is the honest truth about memorizing scripts. When you try to hold 4 paragraphs in your head, your pacing speeds up, your eyes drift off-axis, and you burn ==40 percent== of your edit cutting out filler words.

[CAMERA B] [SMILE / BREATHE]
By narrowing the reading column and placing your eyeline directly beneath the lens barrel, horizontal eye darting disappears completely.

# Real-World Performance Test
[B-ROLL: Voice tracking close-up]
GUEST: Even better, when you switch on ==voice-activated scrolling==, you can pause for emphasis, improvise a side joke, or take a breath — and the script waits patiently for you to resume.

[PAUSE 2s]

HOST: Let's break down the 3 studio settings that make this setup virtually invisible on 4K footage, starting with camera distance and focal length.

# Call to Action
[CAMERA A] <warm smile>
Drop your current focal length in the comments below, and let's dive right into the studio breakdown.`,
  },
  {
    id: 'sample_keynote_launch',
    title: 'Keynote Product Launch',
    folder: 'Keynotes',
    createdAt: 1735689700000,
    updatedAt: 1735689700000,
    snapshots: [],
    content: `# Opening Welcome
[CAMERA A] [SMILE / BREATHE]
HOST: Good morning everyone, and thank you for joining us live from the studio today.

[PAUSE 2s]

Over the last 12 months, our engineering team asked one deceptively simple question: why do the tools built for ==live production== still feel like they were designed two decades ago?

# The Breakthrough
[B-ROLL: Product silhouette reveal]
Today, we are introducing ==Horizon Studio== — a ground-up platform engineered for zero-latency collaboration across every camera, microphone, and control room display.

It runs completely offline when your venue Wi-Fi drops, locks frames at ==120 frames per second==, and adapts in real time to the rhythm of the speaker on stage.

# Three Core Pillars
[CAMERA B]
First, optical clarity. Pure black rendering eliminates glass haloing so talent can read effortlessly under harsh stage spotlights.

[PAUSE 2s]

Second, effortless control. Whether you run a wireless foot pedal, a stage clicker, or natural voice tracking, every transition settles smoothly without a single dropped frame.

Third, instant portability. Your entire show library lives right in your workspace, ready for last-minute script revisions 5 minutes before doors open.

# Closing Invitation
[CAMERA A] <pause and look center lens>
Everything you saw on stage today is available starting ==right now==. Thank you for building the future of live storytelling with us.`,
  },
];

export function createDefaultState(): StorageSchema {
  return {
    version: SCHEMA_VERSION,
    scripts: SAMPLE_SCRIPTS,
    activeScriptId: SAMPLE_SCRIPTS[0].id,
    folders: ['YouTube', 'Keynotes', 'Interviews', 'General'],
    rundownScriptIds: [SAMPLE_SCRIPTS[0].id, SAMPLE_SCRIPTS[1].id],
    interviewCards: SAMPLE_INTERVIEW_CARDS,
    activeCardId: SAMPLE_INTERVIEW_CARDS[0].id,
    settings: { ...DEFAULT_SETTINGS },
    keyBindings: { ...DEFAULT_KEY_BINDINGS },
  };
}

function sanitizeSnapshots(raw: unknown): ScriptSnapshot[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (s): s is ScriptSnapshot =>
        Boolean(s) &&
        typeof s === 'object' &&
        typeof (s as ScriptSnapshot).id === 'string' &&
        typeof (s as ScriptSnapshot).content === 'string' &&
        typeof (s as ScriptSnapshot).timestamp === 'number'
    )
    .slice(0, 10);
}

const VALID_STAR_TAGS = new Set<StarTag>([
  'Key Point',
  'Situation',
  'Task',
  'Action',
  'Result',
]);

function sanitizeBullets(raw: unknown): CueBullet[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (b): b is CueBullet =>
        Boolean(b) &&
        typeof b === 'object' &&
        typeof (b as CueBullet).id === 'string' &&
        typeof (b as CueBullet).text === 'string'
    )
    .map((b) => ({
      id: b.id,
      tag: VALID_STAR_TAGS.has(b.tag) ? b.tag : 'Key Point',
      text: b.text,
    }));
}

function sanitizeInterviewCards(raw: unknown): InterviewCueCard[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return SAMPLE_INTERVIEW_CARDS;
  }
  const cleaned = raw
    .filter(
      (c): c is InterviewCueCard =>
        Boolean(c) &&
        typeof c === 'object' &&
        typeof (c as InterviewCueCard).id === 'string' &&
        typeof (c as InterviewCueCard).question === 'string'
    )
    .map((c) => ({
      id: c.id,
      question: c.question,
      category:
        typeof c.category === 'string' && c.category.trim()
          ? c.category.trim()
          : 'General',
      keywords: Array.isArray(c.keywords)
        ? c.keywords.filter((k): k is string => typeof k === 'string')
        : [],
      bullets: sanitizeBullets(c.bullets),
      fullScript: typeof c.fullScript === 'string' ? c.fullScript : '',
      updatedAt: typeof c.updatedAt === 'number' ? c.updatedAt : Date.now(),
    }));
  return cleaned.length > 0 ? cleaned : SAMPLE_INTERVIEW_CARDS;
}

export function validateAndNormalizeStudioState(
  parsed: Partial<StorageSchema> | null | undefined
): StorageSchema {
  if (!parsed || typeof parsed !== 'object') {
    return createDefaultState();
  }

  const scripts: ScriptItem[] =
    Array.isArray(parsed.scripts) && parsed.scripts.length > 0
      ? parsed.scripts
          .filter(
            (s): s is ScriptItem =>
              Boolean(s) &&
              typeof s.id === 'string' &&
              typeof s.title === 'string' &&
              typeof s.content === 'string'
          )
          .map((s) => ({
            ...s,
            folder:
              typeof s.folder === 'string' && s.folder.trim()
                ? s.folder.trim()
                : 'General',
            createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
            updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : Date.now(),
            snapshots: sanitizeSnapshots(s.snapshots),
          }))
      : SAMPLE_SCRIPTS;

  const validScripts = scripts.length > 0 ? scripts : SAMPLE_SCRIPTS;
  const scriptIdSet = new Set(validScripts.map((s) => s.id));

  const validActiveId = scriptIdSet.has(parsed.activeScriptId || '')
    ? (parsed.activeScriptId as string)
    : validScripts[0].id;

  const folderSet = new Set<string>(['YouTube', 'Keynotes', 'Interviews', 'General']);
  if (Array.isArray(parsed.folders)) {
    parsed.folders.forEach((f) => {
      if (typeof f === 'string' && f.trim()) folderSet.add(f.trim());
    });
  }
  validScripts.forEach((s) => {
    if (s.folder && s.folder.trim()) folderSet.add(s.folder.trim());
  });

  const rundownScriptIds = Array.isArray(parsed.rundownScriptIds)
    ? parsed.rundownScriptIds.filter(
        (id): id is string => typeof id === 'string' && scriptIdSet.has(id)
      )
    : [];

  const interviewCards = sanitizeInterviewCards(parsed.interviewCards);
  const cardIdSet = new Set(interviewCards.map((c) => c.id));
  const activeCardId = cardIdSet.has(parsed.activeCardId || '')
    ? (parsed.activeCardId as string)
    : interviewCards[0].id;

  const mergedSettings: PrompterSettings = {
    ...DEFAULT_SETTINGS,
    ...(parsed.settings && typeof parsed.settings === 'object'
      ? parsed.settings
      : {}),
  };

  mergedSettings.wpm = Math.min(300, Math.max(40, Number(mergedSettings.wpm) || 145));
  mergedSettings.fontSize = Math.min(140, Math.max(24, Number(mergedSettings.fontSize) || 64));
  mergedSettings.lineHeight = Math.min(2.2, Math.max(1.2, Number(mergedSettings.lineHeight) || 1.5));
  mergedSettings.horizontalMargin = Math.min(45, Math.max(10, Number(mergedSettings.horizontalMargin) || 16));
  mergedSettings.eyelinePosition = Math.min(50, Math.max(15, Number(mergedSettings.eyelinePosition) || 32));
  mergedSettings.cameraOpacity = Math.min(100, Math.max(40, Number(mergedSettings.cameraOpacity) || 95));
  mergedSettings.overlayOpacity = Math.min(100, Math.max(35, Number(mergedSettings.overlayOpacity) || 88));

  const mergedKeys: KeyBindings = {
    ...DEFAULT_KEY_BINDINGS,
    ...(parsed.keyBindings && typeof parsed.keyBindings === 'object'
      ? parsed.keyBindings
      : {}),
  };

  // Ensure pre-loaded SUS Ph.D. Defense script is always available even for returning users with cached state
  const phdSample = SAMPLE_SCRIPTS.find((s) => s.id === 'sample_sus_phd_defense');
  const existingIdx = validScripts.findIndex((s) => s.id === 'sample_sus_phd_defense');
  let finalScripts = validScripts;
  let finalActiveId = validActiveId;
  if (phdSample && existingIdx === -1) {
    finalScripts = [phdSample, ...validScripts];
    folderSet.add(phdSample.folder);
    finalActiveId = phdSample.id;
  }

  return {
    version: SCHEMA_VERSION,
    scripts: finalScripts,
    activeScriptId: finalActiveId,
    folders: Array.from(folderSet),
    rundownScriptIds,
    interviewCards,
    activeCardId,
    settings: mergedSettings,
    keyBindings: mergedKeys,
  };
}

export function loadStudioState(): StorageSchema {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createDefaultState();
    }
    const parsed = JSON.parse(raw) as Partial<StorageSchema>;
    return validateAndNormalizeStudioState(parsed);
  } catch {
    return createDefaultState();
  }
}

export interface SaveResult {
  ok: boolean;
  error?: 'quota' | 'storage_unavailable';
}

export function saveStudioState(state: StorageSchema): SaveResult {
  const payload: StorageSchema = {
    ...state,
    version: SCHEMA_VERSION,
  };
  const serialized = JSON.stringify(payload);

  // Mirror automatically to Windows %APPDATA%/CueGlass/studio-data.json when running inside Electron
  if (typeof window !== 'undefined' && window.cueglassDesktop) {
    void window.cueglassDesktop
      .saveStudioDiskBackup(serialized)
      .catch(() => undefined);
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
    return { ok: true };
  } catch (err) {
    // If Electron disk persistence is active, treat browser quota error as non-fatal
    if (typeof window !== 'undefined' && window.cueglassDesktop) {
      return { ok: true };
    }
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        err.code === 22);
    return {
      ok: false,
      error: isQuota ? 'quota' : 'storage_unavailable',
    };
  }
}

export async function loadStudioStateFromDesktopDisk(): Promise<StorageSchema | null> {
  if (typeof window === 'undefined' || !window.cueglassDesktop) return null;
  try {
    const raw = await window.cueglassDesktop.loadStudioDiskBackup();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StorageSchema>;
    return validateAndNormalizeStudioState(parsed);
  } catch {
    return null;
  }
}

export function buildRundownCompositeScript(
  scripts: ScriptItem[],
  rundownIds: string[]
): ScriptItem | null {
  const ordered = rundownIds
    .map((id) => scripts.find((s) => s.id === id))
    .filter((s): s is ScriptItem => Boolean(s));
  if (ordered.length === 0) return null;

  const stitched = ordered
    .map(
      (s, i) =>
        `# Segment ${i + 1}: ${s.title}\n[SEGMENT ${i + 1} OF ${ordered.length}]\n\n${s.content.trim()}`
    )
    .join('\n\n[PAUSE 3s]\n\n');

  return {
    id: 'rundown_composite_live',
    title: `Show Rundown (${ordered.length} segments)`,
    folder: 'Rundown',
    content: stitched,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export function buildInterviewCardMonitorScript(
  card: InterviewCueCard
): ScriptItem {
  const trimmedFull = card.fullScript.trim();
  const bulletsText = card.bullets
    .map((b) => `[${b.tag.toUpperCase()}]\n${b.text.trim()}`)
    .filter(Boolean)
    .join('\n\n');

  const body = trimmedFull
    ? `# ${card.question}\n[${card.category.toUpperCase()}]\n\n${trimmedFull}`
    : `# ${card.question}\n[${card.category.toUpperCase()}]\n\n${bulletsText || 'Add talking points or a full script for this cue card.'}`;

  return {
    id: `card_monitor_${card.id}`,
    title: card.question || 'Interview Cue Card',
    folder: card.category || 'Interview Q&A',
    content: body,
    createdAt: card.updatedAt || Date.now(),
    updatedAt: card.updatedAt || Date.now(),
  };
}

export interface MonitorSnapshotPayload {
  script: ScriptItem;
  settings: Partial<PrompterSettings>;
  sourceLabel?: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded =
    input.replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Encodes the active script + display settings into a URL-safe hash fragment
 * so Pop-Up Monitor windows ALWAYS receive the exact active file even when
 * browser Storage Partitioning isolates an embedded preview iframe from a new tab.
 */
export function encodeMonitorSnapshot(payload: MonitorSnapshotPayload): string {
  try {
    const compact = {
      s: {
        id: payload.script.id,
        t: payload.script.title,
        f: payload.script.folder,
        c: payload.script.content,
        u: payload.script.updatedAt,
      },
      cfg: payload.settings,
      src: payload.sourceLabel || '',
    };
    const json = JSON.stringify(compact);
    const bytes = new TextEncoder().encode(json);
    // Keep URL hash comfortably under browser limits (~48KB encoded)
    if (bytes.length > 36000) {
      return '';
    }
    return `cue=${bytesToBase64Url(bytes)}`;
  } catch {
    return '';
  }
}

export function decodeMonitorSnapshot(
  hashString: string
): MonitorSnapshotPayload | null {
  try {
    const cleaned = hashString.replace(/^#/, '');
    if (!cleaned) return null;
    const params = new URLSearchParams(cleaned);
    const encoded = params.get('cue');
    if (!encoded) return null;
    const bytes = base64UrlToBytes(encoded);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as {
      s?: { id?: string; t?: string; f?: string; c?: string; u?: number };
      cfg?: Partial<PrompterSettings>;
      src?: string;
    };
    if (!parsed?.s || typeof parsed.s.c !== 'string') return null;
    return {
      script: {
        id: typeof parsed.s.id === 'string' ? parsed.s.id : 'monitor_snapshot',
        title:
          typeof parsed.s.t === 'string' && parsed.s.t.trim()
            ? parsed.s.t
            : 'Synced Monitor Script',
        folder: typeof parsed.s.f === 'string' ? parsed.s.f : 'General',
        content: parsed.s.c,
        createdAt: typeof parsed.s.u === 'number' ? parsed.s.u : Date.now(),
        updatedAt: typeof parsed.s.u === 'number' ? parsed.s.u : Date.now(),
      },
      settings: parsed.cfg && typeof parsed.cfg === 'object' ? parsed.cfg : {},
      sourceLabel: typeof parsed.src === 'string' ? parsed.src : undefined,
    };
  } catch {
    return null;
  }
}

export function formatKeyCodeLabel(code: string): string {
  if (code === 'Space') return 'Space';
  if (code === 'ArrowUp') return 'Up';
  if (code === 'ArrowDown') return 'Down';
  if (code === 'ArrowLeft') return 'Left';
  if (code === 'ArrowRight') return 'Right';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}
