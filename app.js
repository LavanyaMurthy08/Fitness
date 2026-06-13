/* =============================================================
   FORM Fitness Planner — app.js
   All logic: state, data, calculations, plan builder, renderer,
   API integration (session-based, no login required)
   ============================================================= */

/* ── Config ──────────────────────────────────────────────────
   After deploying to AWS, replace this with your API Gateway URL.
   Example: 'https://xxxxxxxxxx.execute-api.ap-south-1.amazonaws.com/prod'
   The GitHub Actions pipeline injects this automatically on deploy.
   ---------------------------------------------------------- */
const API_BASE = window.FORM_API_BASE || 'https://1sl31qgpb0.execute-api.us-east-1.amazonaws.com';


/* ── App State ───────────────────────────────────────────────
   Tracks toggle/button selections that aren't standard inputs
   ---------------------------------------------------------- */
const state = {
  sex:        'female',
  goal:       'fat_loss',
  days:       '5',
  level:      'intermediate',
  duration:   '60',
  cardio:     'incline_walk',
  heightUnit: 'cm'
};


/* ── UI Helpers ──────────────────────────────────────────────*/

/**
 * Activates a toggle button and updates state.
 * Called by onclick on every .toggle-btn element.
 */
function setToggle(btn, key, val) {
  state[key] = val;
  btn.closest('.toggle-group')
     .querySelectorAll('.toggle-btn')
     .forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
}

/**
 * Switches between cm and ft/in height inputs.
 */
function setUnit(btn, key, unit) {
  state.heightUnit = unit;
  btn.closest('.unit-toggle')
     .querySelectorAll('button')
     .forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('height-cm').style.display = unit === 'cm' ? 'block' : 'none';
  document.getElementById('height-ft').style.display = unit === 'ft'  ? 'block' : 'none';
}

/** Placeholder — slider oninput calls this, kept for future live BMI preview */
function updateBMI() {}

/** Smooth-scrolls back up to the form */
function scrollToForm() {
  document.querySelector('.form-wrap').scrollIntoView({ behavior: 'smooth' });
}


/* ── Data Collection ─────────────────────────────────────────
   Reads every form input and returns a single plain object
   ---------------------------------------------------------- */
function getData() {
  let heightCm;
  if (state.heightUnit === 'cm') {
    heightCm = parseInt(document.getElementById('height').value);
  } else {
    const ft  = parseInt(document.getElementById('h-feet').value)   || 5;
    const inc = parseInt(document.getElementById('h-inches').value) || 4;
    heightCm  = Math.round((ft * 12 + inc) * 2.54);
  }

  return {
    name:          document.getElementById('name').value.trim() || 'You',
    age:           parseInt(document.getElementById('age').value) || 22,
    sex:           state.sex,
    heightCm,
    currentWeight: parseInt(document.getElementById('current-weight').value),
    goalWeight:    parseInt(document.getElementById('goal-weight').value),
    goal:          state.goal,
    focus:         [...document.querySelectorAll('[name="focus"]:checked')].map(c => c.value),
    days:          parseInt(state.days),
    level:         state.level,
    duration:      parseInt(state.duration),
    cardio:        state.cardio,
    activity:      document.getElementById('activity').value,
    health:        document.getElementById('health-notes').value.trim()
  };
}


/* ── Calculations ────────────────────────────────────────────*/

function calcBMI(weight, heightCm) {
  return (weight / Math.pow(heightCm / 100, 2)).toFixed(1);
}

function bmiCategory(bmi) {
  if (bmi < 18.5) return ['Underweight', 'var(--slate)'];
  if (bmi < 25)   return ['Healthy',     'var(--sage)'];
  if (bmi < 30)   return ['Overweight',  'var(--gold)'];
  return           ['Obese range',  'var(--rust)'];
}

/** Mifflin-St Jeor BMR × activity multiplier = TDEE */
function calcTDEE(d) {
  const bmr = d.sex === 'female'
    ? 10 * d.currentWeight + 6.25 * d.heightCm - 5 * d.age - 161
    : 10 * d.currentWeight + 6.25 * d.heightCm - 5 * d.age + 5;

  const multipliers = {
    sedentary: 1.2,
    light:     1.375,
    moderate:  1.55,
    very:      1.725
  };
  return Math.round(bmr * (multipliers[d.activity] || 1.55));
}

/** Adjusts TDEE based on goal (deficit for fat loss, surplus for muscle/strength) */
function targetCalories(tdee, goal) {
  const adjustments = {
    fat_loss:      -400,
    lean_muscle:   +200,
    recomposition: -150,
    strength:      +300
  };
  return tdee + (adjustments[goal] || -300);
}

/** Rough estimate of weeks to reach goal weight given daily calorie delta */
function timeToGoal(current, goal, calorieDeficit) {
  const kgDiff      = Math.abs(current - goal);
  const weeksPerKg  = 7700 / Math.abs(calorieDeficit) / 7;
  return Math.round(kgDiff * weeksPerKg);
}


/* ── Exercise Database ───────────────────────────────────────
   All exercises referenced when building the weekly plan
   ---------------------------------------------------------- */
const EXERCISES = {
  glutes: [
    { name: 'Barbell Hip Thrust',    sets: '4', reps: '12', note: 'Squeeze glutes at top, 1-sec hold', rest: '90s', tag: 'glutes' },
    { name: 'Romanian Deadlift',     sets: '4', reps: '10', note: 'Hinge at hips, flat back',          rest: '90s', tag: 'glutes' },
    { name: 'Cable Glute Kickback',  sets: '3', reps: '15', note: 'Each leg separately',               rest: '60s', tag: 'glutes' },
    { name: 'Sumo Squat (DB)',       sets: '3', reps: '12', note: 'Toes out 45°, sit into hips',       rest: '75s', tag: 'glutes' },
  ],
  lower_body: [
    { name: 'Leg Press',             sets: '4', reps: '12', note: "Feet hip-width, don't lock knees",  rest: '90s', tag: 'legs' },
    { name: 'Bulgarian Split Squat', sets: '3', reps: '10', note: 'Each leg, rear foot elevated',      rest: '90s', tag: 'legs' },
    { name: 'Leg Extension',         sets: '3', reps: '15', note: 'Full extension, hold 1 sec',        rest: '60s', tag: 'legs' },
    { name: 'Lying Leg Curl',        sets: '3', reps: '15', note: 'Slow eccentric on the way down',    rest: '60s', tag: 'legs' },
    { name: 'Walking Lunge',         sets: '3', reps: '12', note: 'Stay tall, each leg counts',        rest: '75s', tag: 'legs' },
    { name: 'Standing Calf Raise',   sets: '4', reps: '20', note: 'Pause at top and bottom',           rest: '45s', tag: 'legs' },
  ],
  upper_body: [
    { name: 'Incline DB Press',      sets: '4', reps: '12', note: '30–45° incline angle',              rest: '75s', tag: 'chest' },
    { name: 'Lat Pulldown',          sets: '4', reps: '12', note: 'Pull to upper chest, elbows down',  rest: '75s', tag: 'back'  },
    { name: 'Seated Cable Row',      sets: '4', reps: '12', note: 'Squeeze shoulder blades',           rest: '75s', tag: 'back'  },
    { name: 'Overhead DB Press',     sets: '3', reps: '12', note: 'Seated for stability',              rest: '75s', tag: 'chest' },
    { name: 'Cable Fly',             sets: '3', reps: '15', note: 'Control the stretch fully',         rest: '60s', tag: 'chest' },
  ],
  back: [
    { name: 'Single-Arm DB Row',     sets: '3', reps: '12', note: 'Each arm, brace core',              rest: '60s', tag: 'back' },
    { name: 'Face Pulls',            sets: '3', reps: '15', note: 'Elbows high, external rotation',    rest: '60s', tag: 'back' },
    { name: 'Straight Arm Pulldown', sets: '3', reps: '15', note: 'Lats activated throughout',         rest: '60s', tag: 'back' },
  ],
  core: [
    { name: 'Cable Crunch',          sets: '3', reps: '20',  note: 'Round spine, crunch toward floor', rest: '45s', tag: 'core' },
    { name: 'Hanging Knee Raise',    sets: '3', reps: '15',  note: 'Control the swing',                rest: '60s', tag: 'core' },
    { name: 'Dead Bug',              sets: '3', reps: '12',  note: 'Low back pressed to floor',        rest: '45s', tag: 'core' },
    { name: 'Plank Hold',            sets: '3', reps: '45s', note: 'Neutral spine, breathe',           rest: '45s', tag: 'core' },
  ],
  arms: [
    { name: 'Dumbbell Bicep Curl',   sets: '3', reps: '12', note: 'Alternate, no swinging',            rest: '60s', tag: 'back'  },
    { name: 'Tricep Pushdown',       sets: '3', reps: '15', note: 'Elbows pinned to sides',            rest: '60s', tag: 'chest' },
    { name: 'Hammer Curl',           sets: '3', reps: '12', note: 'Neutral grip, full range',          rest: '60s', tag: 'back'  },
    { name: 'Overhead Tricep Ext',   sets: '3', reps: '12', note: 'Keep elbows close to head',         rest: '60s', tag: 'chest' },
  ],
  cardio: {
    incline_walk: { name: 'Incline Treadmill Walk',    note: '10–12% incline, 5.0km/h',    duration: '30 min', tag: 'cardio' },
    cycling:      { name: 'Stationary Bike',            note: 'Moderate-high resistance',   duration: '25 min', tag: 'cardio' },
    running:      { name: 'Treadmill Run / Intervals',  note: '1min sprint, 2min walk',     duration: '25 min', tag: 'cardio' },
    hiit:         { name: 'HIIT Circuit',               note: '20s on, 10s off, 8 rounds',  duration: '20 min', tag: 'cardio' },
  }
};

const GOALS_LABEL = {
  fat_loss:      'Fat Loss',
  lean_muscle:   'Lean Muscle',
  recomposition: 'Body Recomposition',
  strength:      'Strength & Power'
};

const LEVEL_LABEL = {
  beginner:     'Beginner',
  intermediate: 'Intermediate',
  advanced:     'Advanced'
};


/* ── Plan Builder ────────────────────────────────────────────
   Returns a 7-element array (Mon–Sun), each with day info
   ---------------------------------------------------------- */
function buildWeekPlan(d) {
  const days     = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const hasFocus = (f) => d.focus.includes(f);

  const templates5 = [
    {
      focus: 'Glutes + Hamstrings', emoji: '🍑', type: 'strength',
      exercises: [
        ...(hasFocus('glutes') ? EXERCISES.glutes : []),
        ...EXERCISES.lower_body.slice(0, 3)
      ]
    },
    {
      focus: 'Back + Biceps', emoji: '💪', type: 'strength',
      exercises: [
        ...EXERCISES.upper_body.slice(1, 4),
        ...(hasFocus('back') ? EXERCISES.back.slice(0, 2) : []),
        ...(hasFocus('arms') ? EXERCISES.arms.slice(0, 2) : [])
      ]
    },
    {
      focus: 'Chest + Shoulders + Triceps', emoji: '🙌', type: 'strength',
      exercises: [
        EXERCISES.upper_body[0],
        EXERCISES.upper_body[4],
        EXERCISES.upper_body[3],
        ...(hasFocus('arms') ? EXERCISES.arms.slice(2) : [])
      ]
    },
    {
      focus: 'Cardio + Core', emoji: '❤️', type: 'cardio',
      cardio: EXERCISES.cardio[d.cardio],
      exercises: hasFocus('core') ? EXERCISES.core : EXERCISES.core.slice(0, 2)
    },
    {
      focus: 'Quads + Calves', emoji: '🦵', type: 'strength',
      exercises: EXERCISES.lower_body
    }
  ];

  const templates4 = [templates5[0], templates5[1], templates5[3], templates5[4]];

  const templates3 = [
    {
      focus: 'Full Body A', emoji: '🔥', type: 'strength',
      exercises: [
        ...EXERCISES.glutes.slice(0, 2),
        ...EXERCISES.lower_body.slice(0, 2),
        ...EXERCISES.upper_body.slice(0, 2)
      ]
    },
    templates5[3],
    {
      focus: 'Full Body B', emoji: '💪', type: 'strength',
      exercises: [
        ...EXERCISES.glutes.slice(2),
        ...EXERCISES.lower_body.slice(2, 4),
        ...EXERCISES.upper_body.slice(1, 4)
      ]
    }
  ];

  const templates6 = [...templates5];
  templates6[5] = {
    focus: 'Upper Body & Arms', emoji: '💪', type: 'strength',
    exercises: [...EXERCISES.upper_body.slice(0, 3), ...EXERCISES.arms]
  };

  const planMap = { 3: templates3, 4: templates4, 5: templates5, 6: templates6 };
  const plan    = planMap[d.days] || templates5;

  return days.map((day, i) => {
    if (i < d.days) return { day, ...plan[i], isRest: false };
    if (i === 5 && d.days >= 5) return { day, focus: 'Active Recovery / Pilates', emoji: '🧘', type: 'rest', isRest: false, exercises: [] };
    return { day, focus: 'Rest Day', emoji: '😌', type: 'rest', isRest: true, exercises: [] };
  });
}


/* ── Renderer ────────────────────────────────────────────────
   Takes user data + week plan, populates all results sections
   ---------------------------------------------------------- */
function render(d, week) {
  const bmi           = calcBMI(d.currentWeight, d.heightCm);
  const [bmiCat, bmiColor] = bmiCategory(parseFloat(bmi));
  const tdee          = calcTDEE(d);
  const cals          = targetCalories(tdee, d.goal);
  const protein       = Math.round(d.currentWeight * 1.8);
  const carbs         = Math.round((cals * 0.4) / 4);
  const fats          = Math.round((cals * 0.3) / 9);
  const deficit       = cals - tdee;
  const weeks         = timeToGoal(d.currentWeight, d.goalWeight, deficit);
  const weightDiff    = Math.abs(d.currentWeight - d.goalWeight);

  // ── Headline ──
  document.getElementById('res-headline').innerHTML =
    `${d.name}'s <em>${GOALS_LABEL[d.goal]}</em> Plan`;
  document.getElementById('res-subline').textContent =
    `${d.days} days/week · ${d.duration}-minute sessions · ${LEVEL_LABEL[d.level]} level`
    + (d.health ? ` · Note: ${d.health}` : '');

  // ── Stats strip ──
  document.getElementById('stats-strip').innerHTML = `
    <div class="stat-item">
      <div class="stat-val rust">${bmi}</div>
      <div class="stat-label">Current BMI</div>
    </div>
    <div class="stat-item">
      <div class="stat-val">${weightDiff}kg</div>
      <div class="stat-label">To ${d.goalWeight < d.currentWeight ? 'lose' : 'gain'}</div>
    </div>
    <div class="stat-item">
      <div class="stat-val sage">${weeks}</div>
      <div class="stat-label">Est. weeks</div>
    </div>
    <div class="stat-item">
      <div class="stat-val slate">${cals}</div>
      <div class="stat-label">Target kcal/day</div>
    </div>
    <div class="stat-item">
      <div class="stat-val">${Math.abs(deficit)}</div>
      <div class="stat-label">kcal ${deficit < 0 ? 'deficit' : 'surplus'}/day</div>
    </div>
  `;

  // ── BMI tracker ──
  const bmiPct = Math.min(100, Math.max(0, ((parseFloat(bmi) - 15) / (40 - 15)) * 100));
  document.getElementById('bmi-section').innerHTML = `
    <div style="max-width:500px">
      <div style="font-family:'DM Mono',monospace;font-size:10px;letter-spacing:3px;text-transform:uppercase;color:var(--muted);margin-bottom:6px">BMI tracker</div>
      <div style="font-family:'Playfair Display',serif;font-size:22px;font-weight:700">
        ${bmi} <span style="font-size:14px;font-style:italic;color:${bmiColor}">${bmiCat}</span>
      </div>
      <div class="bmi-track">
        <div class="bmi-marker" style="left:${bmiPct}%"></div>
      </div>
      <div class="bmi-labels">
        <span>Underweight</span><span>Healthy</span><span>Over</span><span>Obese</span>
      </div>
    </div>
  `;

  // ── Journey bar ──
  document.getElementById('journey-section').innerHTML = `
    <div style="font-family:'DM Mono',monospace;font-size:10px;letter-spacing:3px;text-transform:uppercase;color:var(--muted);margin-bottom:12px">Your journey</div>
    <div style="display:flex;align-items:center;gap:20px;margin-bottom:16px;flex-wrap:wrap">
      <span style="font-family:'Playfair Display',serif;font-size:32px;font-weight:900">${d.currentWeight}kg</span>
      <div style="flex:1;min-width:100px">
        <div class="progress-bar-wrap">
          <div class="progress-bar-fill" style="width:0%" id="journey-fill"></div>
        </div>
        <div style="font-family:'DM Mono',monospace;font-size:10px;color:var(--muted)">${weeks} weeks to goal</div>
      </div>
      <span style="font-family:'Playfair Display',serif;font-size:32px;font-weight:900;color:var(--rust)">${d.goalWeight}kg</span>
    </div>
  `;

  // ── Weekly grid ──
  document.getElementById('week-grid').innerHTML = week.map((day, i) => {
    const delay = i * 0.08;

    if (day.isRest) return `
      <div class="day-card rest-day" style="animation-delay:${delay}s">
        <div class="day-name">${day.day}</div>
        <span class="day-emoji">😌</span>
        <div class="day-focus">Rest</div>
        <div class="day-badge badge-rest">Rest</div>
      </div>`;

    const badge      = day.type === 'cardio' ? 'badge-cardio' : 'badge-strength';
    const badgeLabel = day.type === 'cardio' ? 'Cardio'       : 'Strength';
    const exList     = (day.exercises || []).slice(0, 4).map(e => `<li>${e.name}</li>`).join('');
    const cardioLine = day.cardio ? `<li>${day.cardio.name} (${day.cardio.duration})</li>` : '';
    const moreCount  = (day.exercises || []).length - 4;

    return `
      <div class="day-card" style="animation-delay:${delay}s">
        <div class="day-name">${day.day}</div>
        <span class="day-emoji">${day.emoji}</span>
        <div class="day-badge ${badge}">${badgeLabel}</div>
        <div class="day-focus">${day.focus}</div>
        <ul class="day-exercises">
          ${cardioLine}${exList}
          ${moreCount > 0 ? `<li>+${moreCount} more</li>` : ''}
        </ul>
      </div>`;
  }).join('');

  // ── Exercise table ──
  const allExercises = [];
  week.forEach(day => {
    if (day.isRest) return;
    if (day.cardio) {
      allExercises.push({
        name: day.cardio.name,
        note: day.cardio.note,
        day:  day.day,
        sets: '1',
        reps: day.cardio.duration,
        tag:  'cardio',
        rest: '—'
      });
    }
    (day.exercises || []).forEach(ex => allExercises.push({ ...ex, day: day.day }));
  });

  document.getElementById('ex-body').innerHTML = allExercises.map(ex => `
    <tr>
      <td>
        <div class="ex-name">${ex.name}</div>
        <div class="ex-note">${ex.note}</div>
      </td>
      <td style="font-family:'DM Mono',monospace;font-size:12px;color:var(--muted)">${ex.day}</td>
      <td style="font-family:'DM Mono',monospace;font-size:13px;font-weight:500">${ex.sets} × ${ex.reps}</td>
      <td><span class="ex-tag tag-${ex.tag}">${ex.tag}</span></td>
      <td style="font-family:'DM Mono',monospace;font-size:12px;color:var(--muted)">${ex.rest}</td>
    </tr>
  `).join('');

  // ── Nutrition cards ──
  const nutriColors = ['var(--rust)', 'var(--sage)', 'var(--slate)', 'var(--gold)'];
  document.getElementById('nutri-grid').innerHTML = [
    { val: cals,    unit: 'kcal', label: 'Daily Calories' },
    { val: protein, unit: 'g',    label: 'Protein / day'  },
    { val: carbs,   unit: 'g',    label: 'Carbs / day'    },
    { val: fats,    unit: 'g',    label: 'Fats / day'     },
  ].map((n, i) => `
    <div class="nutri-card" style="animation-delay:${i * 0.1}s">
      <div class="nutri-val" style="color:${nutriColors[i]}">${n.val}</div>
      <div class="nutri-unit">${n.unit}</div>
      <div class="nutri-label">${n.label}</div>
    </div>
  `).join('');

  // ── Tips ──
  const goalTips = {
    fat_loss: [
      { icon: '🔥', title: 'Stay in deficit',   text: `Eat around ${cals} kcal daily. A consistent ${Math.abs(deficit)} kcal deficit creates steady fat loss without muscle loss.` },
      { icon: '💪', title: 'Lift heavy',         text: "Counter-intuitively, heavier weights during fat loss preserve lean muscle. Don't drop weight just because you're in a deficit." },
      { icon: '💧', title: 'Drink 2.5–3L',       text: 'Water boosts metabolism by up to 30% for 90 minutes after drinking. It also prevents hunger confusion.' },
    ],
    lean_muscle: [
      { icon: '🍳', title: `${protein}g protein daily`, text: 'Protein is the raw material for muscle. Hit this target every single day — spread it across 3–4 meals.' },
      { icon: '📈', title: 'Progressive overload',      text: 'Add a little more weight or 1 extra rep every week. This is the only proven mechanism for muscle growth.' },
      { icon: '😴', title: 'Sleep 7–9 hours',           text: '70% of muscle-building hormones are released during sleep. Training hard but sleeping badly = wasted effort.' },
    ],
    recomposition: [
      { icon: '⚖️', title: 'Eat at maintenance', text: `${cals} kcal keeps you in recomposition territory — burning fat and building muscle simultaneously. Slower, but both goals met.` },
      { icon: '🔄', title: 'Protein is priority', text: `${protein}g protein daily is non-negotiable for recomp. It fuels muscle growth while protecting against fat storage.` },
      { icon: '📏', title: 'Ignore the scale',    text: 'Recomp looks like no weight change, but your body is transforming. Measure progress with photos and how clothes fit.' },
    ],
    strength: [
      { icon: '🏋️', title: 'Compound lifts first',  text: 'Deadlifts, squats, hip thrusts, rows — these multi-joint movements drive the most strength gains.' },
      { icon: '😴', title: 'Longer rest periods',    text: 'For strength, rest 2–3 minutes between heavy sets. Short rests are for hypertrophy, not max strength.' },
      { icon: '🍳', title: 'Slight calorie surplus', text: `${cals} kcal supports strength gains. Undereating while chasing strength = poor performance and slow progress.` },
    ],
  };

  document.getElementById('tips-grid').innerHTML = (goalTips[d.goal] || goalTips.fat_loss)
    .map((t, i) => `
      <div class="tip-card" style="animation-delay:${i * 0.1}s">
        <span class="tip-icon">${t.icon}</span>
        <div class="tip-title">${t.title}</div>
        <p class="tip-text">${t.text}</p>
      </div>
    `).join('');

  // ── Suggestions ──
  document.getElementById('suggest-box').innerHTML = `
    <h3>Want to go further?</h3>
    <p>Here's what would make this plan even more powerful for you:</p>
    <div class="suggest-tags">
      <div class="suggest-tag">📱 Track workouts in an app</div>
      <div class="suggest-tag">📸 Weekly progress photos</div>
      <div class="suggest-tag">🌸 Sync with your menstrual cycle</div>
      <div class="suggest-tag">🍽 Log meals with MyFitnessPal</div>
      <div class="suggest-tag">📉 Weigh yourself weekly (same day, morning)</div>
      <div class="suggest-tag">💤 Track sleep quality</div>
      <div class="suggest-tag">🧘 Add a mobility day</div>
      <div class="suggest-tag">💉 Get bloodwork done (Iron, Vit D, B12)</div>
    </div>
  `;
}


/* ── Session Management ──────────────────────────────────────
   Anonymous session ID stored in localStorage — no login needed
   ---------------------------------------------------------- */
function getSessionId() {
  let sid = localStorage.getItem('form_session_id');
  if (!sid) {
    sid = 'sess_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
    localStorage.setItem('form_session_id', sid);
  }
  return sid;
}


/* ── API Calls ───────────────────────────────────────────────
   Save to / load from DynamoDB via API Gateway + Lambda
   ---------------------------------------------------------- */

/** POST /plans — saves current plan to DynamoDB */
async function savePlanToBackend(planData) {
  if (!API_BASE) return;  // no backend configured (local dev)
  try {
    const res = await fetch(`${API_BASE}/plans`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: getSessionId(),
        plan:      planData,
        createdAt: new Date().toISOString()
      })
    });
    if (!res.ok) console.warn('Save failed:', res.status);
  } catch (e) {
    console.warn('Could not save plan to backend:', e);
  }
}

/** GET /plans/{sessionId} — loads last saved plan (for future use) */
async function loadLastPlan() {
  if (!API_BASE) return null;
  try {
    const res = await fetch(`${API_BASE}/plans/${getSessionId()}`);
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  }
}


/* ── Main Entry Point ────────────────────────────────────────
   Called by the "Build my plan" button
   ---------------------------------------------------------- */
function generatePlan() {
  const d       = getData();
  const btn     = document.getElementById('gen-btn');
  const loader  = document.getElementById('loader');
  const results = document.getElementById('results');

  // Loading state
  btn.classList.add('loading');
  btn.querySelector('span').textContent = 'Building...';
  loader.classList.add('visible');
  results.classList.remove('visible');

  // Small artificial delay so the loader is visible
  setTimeout(() => {
    const week = buildWeekPlan(d);
    render(d, week);

    loader.classList.remove('visible');
    results.classList.add('visible');
    btn.classList.remove('loading');
    btn.querySelector('span').textContent = 'Build my plan';

    results.scrollIntoView({ behavior: 'smooth', block: 'start' });

    // Save to backend after results are shown
    savePlanToBackend(d);
  }, 1200);
}
