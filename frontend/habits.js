document.addEventListener('DOMContentLoaded', async () => {
    const habitsGrid = document.getElementById('habitsGrid');
    const createHabitForm = document.getElementById('createHabitForm');
    const newHabitInput = document.getElementById('newHabitInput');

    let habits = [];
    let habitLogs = []; // Array of {habit_id, log_date}

    // Local DB Init
    if (!window.simulatedHabitsDB) {
       window.simulatedHabitsDB = window.localStorage.getItem('simulatedHabitsDB') 
          ? JSON.parse(window.localStorage.getItem('simulatedHabitsDB')) : [];
    }
    if (!window.simulatedHabitLogsDB) {
       window.simulatedHabitLogsDB = window.localStorage.getItem('simulatedHabitLogsDB') 
          ? JSON.parse(window.localStorage.getItem('simulatedHabitLogsDB')) : [];
    }

    const saveLocal = () => {
       window.localStorage.setItem('simulatedHabitsDB', JSON.stringify(window.simulatedHabitsDB));
       window.localStorage.setItem('simulatedHabitLogsDB', JSON.stringify(window.simulatedHabitLogsDB));
    };

    const getLocalDateStr = (d = new Date()) => {
       let month = '' + (d.getMonth() + 1), day = '' + d.getDate(), year = d.getFullYear();
       if (month.length < 2) month = '0' + month;
       if (day.length < 2) day = '0' + day;
       return [year, month, day].join('-');
    };

    const todayStr = getLocalDateStr(new Date());

    const loadHabits = async () => {
       try {
         if (window.supabaseClient && !window.APP_CONFIG.SUPABASE_URL.includes('placeholder')) {
            const { data: { user } } = await window.supabaseClient.auth.getUser();
            const [hRes, lRes] = await Promise.all([
               window.supabaseClient.from('habits').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
               window.supabaseClient.from('habit_logs').select('*').eq('user_id', user.id)
            ]);
            habits = hRes.data || [];
            habitLogs = lRes.data || [];
         } else {
            habits = [...window.simulatedHabitsDB].reverse();
            habitLogs = [...window.simulatedHabitLogsDB];
         }
         renderHabits();
       } catch (err) {
         console.error("Failed loading habits", err);
       }
    };

    // Calculate Streak
    const calculateStreak = (habitId) => {
       const logs = habitLogs.filter(l => l.habit_id === habitId).map(l => l.log_date);
       if (logs.length === 0) return 0;

       // Sort descending dates
       logs.sort((a, b) => new Date(b) - new Date(a));
       
       // Remove duplicates safely
       const uniqueLogs = [...new Set(logs)];

       let currentStreak = 0;
       let targetDate = new Date();
       targetDate.setHours(0,0,0,0);

       // Check if logged today or yesterday
       const lastLogDate = new Date(uniqueLogs[0] + 'T00:00:00');
       const diffDays = Math.round((targetDate - lastLogDate) / (1000 * 60 * 60 * 24));
       
       if (diffDays > 1) {
          // If the last log was more than 1 day ago (not today or yesterday), streak is broken.
          return 0;
       }

       // Count consecutive days
       let expectedDate = new Date(uniqueLogs[0] + 'T00:00:00');
       for (let i = 0; i < uniqueLogs.length; i++) {
          const logD = new Date(uniqueLogs[i] + 'T00:00:00');
          if (logD.getTime() === expectedDate.getTime()) {
             currentStreak++;
             expectedDate.setDate(expectedDate.getDate() - 1); // step one day back
          } else {
             break;
          }
       }
       return currentStreak;
    };

    const renderHabits = () => {
       habitsGrid.innerHTML = '';
       if (habits.length === 0) {
          habitsGrid.innerHTML = `<div class="no-data-msg" style="grid-column: 1/-1;">No habits tracked yet. Start now!</div>`;
          return;
       }

       habits.forEach(h => {
          const streak = calculateStreak(h.id);
          const isLoggedToday = habitLogs.some(l => l.habit_id === h.id && l.log_date === todayStr);

          // Badges Logic
          const badgesHtml = [];
          if(streak >= 21) badgesHtml.push(`<span class="h-badge badge-bronze"><i class="ph ph-medal"></i>21 Days</span>`);
          if(streak >= 50) badgesHtml.push(`<span class="h-badge badge-silver"><i class="ph ph-medal"></i>50 Days</span>`);
          if(streak >= 100) badgesHtml.push(`<span class="h-badge badge-gold"><i class="ph ph-medal"></i>100+ Days</span>`);

          const card = document.createElement('div');
          card.className = 'habit-card';
          card.innerHTML = `
             <div class="habit-header">
                <h3>${h.title}</h3>
                <div style="display:flex;gap:0.5rem;align-items:center;">
                  <div class="streak-box">
                    <i class="ph-fill ph-fire"></i>
                    <span>${streak}</span>
                  </div>
                  <button class="delete-habit-btn" title="Delete habit" style="background:none;border:none;cursor:pointer;color:var(--text-muted);font-size:1.1rem;padding:0.2rem;border-radius:6px;transition:color 0.2s;" data-id="${h.id}">
                    <i class="ph ph-trash"></i>
                  </button>
                </div>
             </div>
             
             <div class="habit-badges">
                ${badgesHtml.length > 0 ? badgesHtml.join('') : '<span style="color:var(--text-muted);font-size:0.8rem;">No badges yet</span>'}
             </div>

             <div class="habit-footer">
                <span style="color:var(--text-muted);font-size:0.85rem;">${isLoggedToday ? 'Completed Today!' : 'Pending...'}</span>
                <button class="log-btn ${isLoggedToday ? 'done' : ''}" data-id="${h.id}">
                   ${isLoggedToday ? '<i class="ph ph-check"></i> Logged' : 'Log Habit'}
                </button>
             </div>
          `;
          
          const btn = card.querySelector('.log-btn');
          if(!isLoggedToday) {
             btn.addEventListener('click', () => logHabit(h.id));
          } else {
             btn.style.cursor = 'default';
          }

          const delBtn = card.querySelector('.delete-habit-btn');
          delBtn.addEventListener('mouseenter', () => delBtn.style.color = '#ef4444');
          delBtn.addEventListener('mouseleave', () => delBtn.style.color = 'var(--text-muted)');
          delBtn.addEventListener('click', () => deleteHabit(h.id));

          habitsGrid.appendChild(card);
       });
    };

    const logHabit = async (habitId) => {
       try {
         if (window.supabaseClient && !window.APP_CONFIG.SUPABASE_URL.includes('placeholder')) {
            const { data: { user } } = await window.supabaseClient.auth.getUser();
            await window.supabaseClient.from('habit_logs').insert([{
               habit_id: habitId,
               user_id: user.id,
               log_date: todayStr
            }]);
         } else {
            window.simulatedHabitLogsDB.push({
               id: Date.now().toString(),
               habit_id: habitId,
               log_date: todayStr
            });
            saveLocal();
         }
         await loadHabits(); 
         
         // Trigger global toast if method exists
         if(window.showToast) {
            window.showToast("Habit Logged! Keep the fire burning.", "ph-fire");
         } else {
            // Lazy load toast if navigating directly
            alert("Habit Logged! Keep the fire burning 🔥");
         }

       } catch (err) {
         console.error("Failed to log habit", err);
       }
     };

     const deleteHabit = async (habitId) => {
        if (!confirm('Delete this habit and all its logs? This cannot be undone.')) return;
        try {
          if (window.supabaseClient && !window.APP_CONFIG.SUPABASE_URL.includes('placeholder')) {
             await window.supabaseClient.from('habit_logs').delete().eq('habit_id', habitId);
             await window.supabaseClient.from('habits').delete().eq('id', habitId);
          } else {
             window.simulatedHabitsDB    = window.simulatedHabitsDB.filter(h => h.id !== habitId);
             window.simulatedHabitLogsDB = window.simulatedHabitLogsDB.filter(l => l.habit_id !== habitId);
             saveLocal();
          }
          await loadHabits();
        } catch (err) {
          console.error('Failed to delete habit', err);
        }
     };

    createHabitForm.addEventListener.addEventListener('submit', async (e) => {
       e.preventDefault();
       const title = newHabitInput.value.trim();
       if(!title) return;

       try {
         if (window.supabaseClient && !window.APP_CONFIG.SUPABASE_URL.includes('placeholder')) {
            const { data: { user } } = await window.supabaseClient.auth.getUser();
            await window.supabaseClient.from('habits').insert([{
               user_id: user.id,
               title: title
            }]);
         } else {
            window.simulatedHabitsDB.push({
               id: Date.now().toString(),
               title: title
            });
            saveLocal();
         }
         newHabitInput.value = '';
         await loadHabits();
       } catch (err) {
         console.error("Failed creating habit", err);
       }
    });

    loadHabits();
});
