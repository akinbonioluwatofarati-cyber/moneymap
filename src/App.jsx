import { useEffect, useMemo, useState } from 'react'
import {
  Activity, ArrowDownLeft, ArrowUpRight, Bell, CalendarDays, Check, ChevronDown,
  ChevronRight, CircleHelp, Download, Eye, EyeOff, Home, Lightbulb, LogOut,
  Menu, Plus, Settings, ShieldCheck, Sparkles, Target, Trash2, TrendingUp,
  Wallet, X, Zap
} from 'lucide-react'
import { supabase, isSupabaseConfigured } from './lib/supabase'

const NGN = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 })
const formatMoney = (kobo = 0) => NGN.format(Number(kobo || 0) / 100)
const toKobo = value => Math.round(Number(value) * 100)
const today = () => { const date = new Date(); return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0') }
const monthLabel = date => date.toLocaleDateString('en-NG', { month: 'short' })

export default function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('Overview')
  const [goals, setGoals] = useState([])
  const [transactions, setTransactions] = useState([])
  const [profile, setProfile] = useState(null)
  const [notice, setNotice] = useState('')
  const [noticeType, setNoticeType] = useState('success')
  const [busy, setBusy] = useState(false)
  const [authMode, setAuthMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [modal, setModal] = useState('')
  const [goalName, setGoalName] = useState('')
  const [goalTargetInput, setGoalTargetInput] = useState('')
  const [goalDate, setGoalDate] = useState('')
  const [txKind, setTxKind] = useState('expense')
  const [txAmount, setTxAmount] = useState('')
  const [txCategory, setTxCategory] = useState('Food')
  const [txNote, setTxNote] = useState('')
  const [txDate, setTxDate] = useState(today())
  const [selectedGoal, setSelectedGoal] = useState('')
  const [installPrompt, setInstallPrompt] = useState(null)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [settingsName, setSettingsName] = useState('')
  const [coachQuestion, setCoachQuestion] = useState('')
  const [coachAnswer, setCoachAnswer] = useState('')
  const [coachBusy, setCoachBusy] = useState(false)

  const notify = (message, type = 'success') => {
    setNotice(message)
    setNoticeType(type)
  }

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    let alive = true
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return
      if (error) notify(error.message, 'error')
      setSession(data?.session || null)
      setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
    })
    return () => { alive = false; subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    if (session) loadData()
    else { setGoals([]); setTransactions([]); setProfile(null) }
  }, [session])

  useEffect(() => {
    const onInstall = event => { event.preventDefault(); setInstallPrompt(event) }
    const onInstalled = () => { setInstallPrompt(null); notify('MoneyMap was installed successfully!') }
    window.addEventListener('beforeinstallprompt', onInstall)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstall)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  async function loadData() {
    const userId = session?.user?.id
    if (!userId) return
    const [goalResult, transactionResult, profileResult] = await Promise.all([
      supabase.from('savings_goals').select('*').order('created_at', { ascending: false }),
      supabase.from('money_transactions').select('*').order('occurred_on', { ascending: false }).limit(1000),
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    ])
    const error = goalResult.error || transactionResult.error || profileResult.error
    if (error) notify(error.message, 'error')
    else {
      setGoals(goalResult.data || [])
      setTransactions(transactionResult.data || [])
      setProfile(profileResult.data || null)
      setSettingsName(profileResult.data?.display_name || '')
    }
  }

  async function handleAuth(event) {
    event.preventDefault()
    setBusy(true)
    setNotice('')
    const result = authMode === 'signup'
      ? await supabase.auth.signUp({ email: email.trim(), password, options: { data: { display_name: displayName.trim() } } })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (result.error) notify(result.error.message, 'error')
    else if (authMode === 'signup' && !result.data.session) notify('Account created. Check your email to confirm your address, then sign in.')
  }

  async function resetPassword() {
    if (!email.trim()) return notify('Enter your email address first.', 'error')
    setBusy(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim())
    setBusy(false)
    notify(error ? error.message : 'Password reset instructions have been sent to your email.', error ? 'error' : 'success')
  }

  async function addGoal(event) {
    event.preventDefault()
    const amount = toKobo(goalTargetInput)
    if (!goalName.trim() || !Number.isFinite(amount) || amount < 100) return notify('Enter a goal name and a target of at least ₦1.', 'error')
    setBusy(true)
    const { error } = await supabase.from('savings_goals').insert({
      user_id: session.user.id, name: goalName.trim(), target_amount_kobo: amount,
      target_date: goalDate || null
    })
    setBusy(false)
    if (error) notify(error.message, 'error')
    else {
      setGoalName(''); setGoalTargetInput(''); setGoalDate(''); setModal('')
      notify('Your new savings goal is ready!'); loadData()
    }
  }

  async function addTransaction(event) {
    event.preventDefault()
    const amount = toKobo(txAmount)
    if (!Number.isFinite(amount) || amount < 100) return notify('Enter an amount of at least ₦1.', 'error')
    setBusy(true)
    const result = txKind === 'saving' && selectedGoal
      ? await supabase.rpc('record_goal_contribution_on_date', {
          p_goal_id: selectedGoal, p_amount_kobo: amount, p_note: txNote.trim() || null, p_occurred_on: txDate
        })
      : await supabase.from('money_transactions').insert({
          user_id: session.user.id, kind: txKind, amount_kobo: amount,
          category: txCategory, note: txNote.trim() || null, occurred_on: txDate
        })
    setBusy(false)
    if (result.error) notify(result.error.message, 'error')
    else {
      setTxAmount(''); setTxNote(''); setSelectedGoal(''); setTxDate(today()); setModal('')
      notify('Your money record has been saved.'); loadData()
    }
  }

  async function deleteTransaction(item) {
    if (!window.confirm('Delete this transaction? If it is linked to a savings goal, the goal progress will also be adjusted.')) return
    const { error } = await supabase.rpc('delete_money_transaction', { p_transaction_id: item.id })
    if (error) notify(error.message, 'error')
    else { notify('Transaction deleted.'); loadData() }
  }

  async function deleteGoal(goal) {
    if (!window.confirm('Delete this savings goal? Its transaction history will remain in your activity.')) return
    const { error } = await supabase.from('savings_goals').delete().eq('id', goal.id)
    if (error) notify(error.message, 'error')
    else { notify('Savings goal deleted.'); loadData() }
  }

  async function saveProfile(event) {
    event.preventDefault()
    setBusy(true)
    const { error } = await supabase.from('profiles').update({ display_name: settingsName.trim() }).eq('id', session.user.id)
    setBusy(false)
    if (error) notify(error.message, 'error')
    else { setProfile({ ...profile, display_name: settingsName.trim() }); notify('Your profile was updated.') }
  }

  async function askCoach(event) {
    event.preventDefault()
    const question = coachQuestion.trim()
    if (!question) return
    setCoachBusy(true)
    setCoachAnswer('')
    try {
      const { data: { session: currentSession } } = await supabase.auth.getSession()
      if (!currentSession?.access_token) throw new Error('Please sign in again to use MoneyMap Coach.')
      const response = await fetch('/.netlify/functions/money-coach', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + currentSession.access_token
        },
        body: JSON.stringify({
          question,
          snapshot: {
            income: monthIncome,
            expenses: monthExpenses,
            saved: goalSaved,
            goals: goals.map(goal => ({ name: goal.name, target: Number(goal.target_amount_kobo), saved: Number(goal.current_amount_kobo) }))
          }
        })
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'MoneyMap Coach could not answer right now.')
      setCoachAnswer(result.answer || 'I could not create an answer. Please try again.')
    } catch (error) {
      notify(error.message || 'Could not connect to MoneyMap Coach.', 'error')
    } finally {
      setCoachBusy(false)
    }
  }

  async function installApp() {
    if (installPrompt) {
      await installPrompt.prompt()
      await installPrompt.userChoice
      setInstallPrompt(null)
    } else {
      notify('On iPhone or iPad, open your browser Share menu and choose “Add to Home Screen”. On a computer, look for the install icon in your browser address bar.', 'info')
    }
  }

  const totals = useMemo(() => transactions.reduce((acc, item) => {
    if (item.kind === 'income') acc.income += Number(item.amount_kobo)
    if (item.kind === 'expense') acc.expenses += Number(item.amount_kobo)
    if (item.kind === 'saving') acc.saved += Number(item.amount_kobo)
    return acc
  }, { income: 0, expenses: 0, saved: 0 }), [transactions])

  const goalSaved = goals.reduce((sum, goal) => sum + Number(goal.current_amount_kobo), 0)
  const goalTarget = goals.reduce((sum, goal) => sum + Number(goal.target_amount_kobo), 0)
  const monthStart = today().slice(0, 7) + '-01'
  const monthTransactions = transactions.filter(t => t.occurred_on >= monthStart)
  const monthIncome = monthTransactions.filter(t => t.kind === 'income').reduce((sum, t) => sum + Number(t.amount_kobo), 0)
  const monthExpenses = monthTransactions.filter(t => t.kind === 'expense').reduce((sum, t) => sum + Number(t.amount_kobo), 0)
  const name = profile?.display_name || session?.user?.email?.split('@')[0] || 'there'

  const chartMonths = useMemo(() => {
    const now = new Date()
    return Array.from({ length: 6 }, (_, index) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1)
      const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
      const items = transactions.filter(t => String(t.occurred_on).slice(0, 7) === key)
      return {
        label: monthLabel(d),
        income: items.filter(t => t.kind === 'income').reduce((s, t) => s + Number(t.amount_kobo), 0),
        expense: items.filter(t => t.kind === 'expense').reduce((s, t) => s + Number(t.amount_kobo), 0)
      }
    })
  }, [transactions])

  const maxChart = Math.max(1, ...chartMonths.flatMap(m => [m.income, m.expense]))

  if (loading) return <div className="loading-screen"><div className="brand-mark">M</div><p>Getting your MoneyMap ready…</p></div>

  if (!isSupabaseConfigured) return <div className="setup-screen"><div className="brand"><div className="brand-mark">M</div><b>MoneyMap</b></div><span className="eyebrow">YOUR MONEY. YOUR GOALS.</span><h1>Your next chapter <em>starts here.</em></h1><p>MoneyMap is ready to connect to its secure database. Add the Supabase project URL and publishable key to your environment settings to activate accounts and personal records.</p><div className="setup-card"><ShieldCheck size={25}/><h3>Secure connection setup</h3><p>Use the Supabase project URL and publishable key. Never put a secret or service-role key in a browser app.</p></div></div>

  if (!session) return <AuthScreen
    authMode={authMode} setAuthMode={setAuthMode} email={email} setEmail={setEmail}
    password={password} setPassword={setPassword} displayName={displayName}
    setDisplayName={setDisplayName} showPassword={showPassword}
    setShowPassword={setShowPassword} busy={busy} notice={notice}
    onSubmit={handleAuth} onReset={resetPassword}
  />

  const nav = [
    { label: 'Overview', icon: Home },
    { label: 'Savings goals', icon: Target },
    { label: 'Transactions', icon: Wallet },
    { label: 'Savings coach', icon: Sparkles },
    { label: 'MoneyMap Pro', icon: Zap },
    { label: 'Settings', icon: Settings }
  ]

  return <div className="app-shell">
    <aside className={mobileMenu ? 'sidebar open' : 'sidebar'}>
      <div className="brand"><div className="brand-mark">M</div><b>MoneyMap</b></div>
      <div className="side-label">YOUR WORKSPACE</div>
      <nav>{nav.map(({ label, icon: Icon }) => <button key={label} className={tab === label ? 'nav-item active' : 'nav-item'} onClick={() => { setTab(label); setMobileMenu(false) }}><Icon size={18}/>{label}{label === 'MoneyMap Pro' && <span className="pro-dot"/>}</button>)}</nav>
      <div className="sidebar-bottom">
        <div className="help-card"><Lightbulb size={18}/><b>Small steps count.</b><p>Every good money habit begins with one small step.</p></div>
        <button className="nav-item" onClick={() => supabase.auth.signOut()}><LogOut size={18}/> Sign out</button>
      </div>
    </aside>

    <main className="main-content">
      <header className="topbar">
        <div className="topbar-title">
          <button className="mobile-menu-button" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Toggle menu"><Menu size={20}/></button>
          <div><span className="eyebrow">YOUR PERSONAL MONEY SPACE</span><h2>{tab === 'Overview' ? 'Your overview' : tab}</h2></div>
        </div>
        <div className="top-actions">
          <button className="install-button" onClick={installApp}><Download size={15}/><span>Install app</span></button>
          <span className="currency-pill">₦ NGN</span>
          <div className="avatar">{String(name).slice(0, 1).toUpperCase()}</div>
        </div>
      </header>

      {notice && <div className={'notice global-notice ' + noticeType} role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={16}/></button></div>}

      {tab === 'Overview' && <>
        <section className="welcome-banner">
          <div className="welcome-copy"><span className="banner-tag">A FRESH START, EVERY DAY</span><h1>Hello, {name.split(' ')[0]}!<br/>Let’s make money <em>move.</em></h1><p>Your goals are worth planning for. Take one small step today.</p><button className="banner-button" onClick={() => { setModal('goal'); setGoalName(''); }}><Plus size={17}/> Create a savings goal</button></div>
          <div className="banner-art" aria-hidden="true"><div className="art-sun"/><div className="art-coin coin-a">₦</div><div className="art-coin coin-b">₦</div><div className="art-leaf">✳</div><div className="art-pot">M</div></div>
        </section>

        <section className="stats-grid">
          <Stat icon={Wallet} label="Total saved" value={formatMoney(totals.saved)} tone="green" hint="All recorded savings"/>
          <Stat icon={ArrowDownLeft} label="Income this month" value={formatMoney(monthIncome)} tone="blue" hint="Money received"/>
          <Stat icon={ArrowUpRight} label="Expenses this month" value={formatMoney(monthExpenses)} tone="orange" hint="Money spent"/>
          <Stat icon={Target} label="Active goals" value={goals.length} tone="purple" hint="Your savings targets"/>
        </section>

        <section className="panel chart-panel">
          <PanelHeading eyebrow="THE BIGGER PICTURE" title="Income & spending" />
          <div className="chart-legend"><span><i className="legend-income"/>Income</span><span><i className="legend-expense"/>Expenses</span></div>
          <div className="bar-chart">{chartMonths.map(month => <div className="chart-month" key={month.label}>
            <div className="chart-bars">
              <div className="chart-bar income-bar" style={{ height: Math.max(3, month.income / maxChart * 100) + '%' }} title={'Income ' + formatMoney(month.income)} />
              <div className="chart-bar expense-bar" style={{ height: Math.max(3, month.expense / maxChart * 100) + '%' }} title={'Expenses ' + formatMoney(month.expense)} />
            </div><span>{month.label}</span>
          </div>)}</div>
          <p className="chart-caption">Based on the income and expense records you have entered in MoneyMap.</p>
        </section>

        <section className="dashboard-grid">
          <div className="panel goals-panel">
            <PanelHeading eyebrow="KEEP MOVING FORWARD" title="Your savings goals" action="See all" onAction={() => setTab('Savings goals')}/>
            {goals.length === 0 ? <Empty icon={Target} title="Your first goal starts here" text="Give your savings a purpose. Create a goal and watch your progress grow." action={() => setModal('goal')}/> : goals.slice(0, 4).map(goal => <GoalRow key={goal.id} goal={goal} onDelete={() => deleteGoal(goal)}/>)}
          </div>
          <div className="panel snapshot-panel">
            <PanelHeading eyebrow="A QUICK LOOK" title="Savings snapshot"/>
            <div className="snapshot-total">{formatMoney(goalSaved)}</div><span className="muted">Saved towards your goals</span>
            <div className="snapshot-track"><i style={{ width: goalTarget ? Math.min(100, goalSaved / goalTarget * 100) + '%' : '0%' }}/></div>
            <div className="snapshot-foot"><span>{goals.length} goals</span><b>{goalTarget ? Math.round(goalSaved / goalTarget * 100) : 0}% of target</b></div>
            <div className="tip-box"><Sparkles size={17}/><p><b>One helpful reminder</b><br/>A small amount saved regularly can add up over time.</p></div>
          </div>
        </section>

        <section className="panel activity-panel">
          <PanelHeading eyebrow="MONEY IN MOTION" title="Recent transactions" action="View all" onAction={() => setTab('Transactions')}/>
          {transactions.length === 0 ? <p className="muted empty-line">Your recorded activity will appear here.</p> : transactions.slice(0, 5).map(item => <TransactionRow key={item.id} item={item}/>)}
        </section>
      </>}

      {tab === 'Savings goals' && <section className="panel page-panel">
        <PanelHeading eyebrow="DREAM IT. PLAN IT. SAVE FOR IT." title="All savings goals" action={<button className="primary" onClick={() => setModal('goal')}><Plus size={16}/> New goal</button>}/>
        {goals.length === 0 ? <Empty icon={Target} title="No goals yet" text="Create your first savings goal to get started." action={() => setModal('goal')}/> : goals.map(goal => <GoalRow key={goal.id} goal={goal} onDelete={() => deleteGoal(goal)} onContribute={() => { setTxKind('saving'); setSelectedGoal(goal.id); setModal('transaction') }}/>)}
      </section>}

      {tab === 'Transactions' && <section className="panel page-panel">
        <PanelHeading eyebrow="YOUR MONEY, CLEARLY TRACKED" title="Transactions" action={<button className="primary" onClick={() => setModal('transaction')}><Plus size={16}/> Add record</button>}/>
        <div className="transaction-summary"><div><span>Income</span><b className="amount-positive">{formatMoney(totals.income)}</b></div><div><span>Expenses</span><b className="amount-negative">{formatMoney(totals.expenses)}</b></div><div><span>Savings</span><b>{formatMoney(totals.saved)}</b></div></div>
        {transactions.length === 0 ? <Empty icon={Activity} title="No transactions yet" text="Add an income, expense or savings record to see it here." action={() => setModal('transaction')}/> : transactions.map(item => <TransactionRow key={item.id} item={item} onDelete={() => deleteTransaction(item)}/>)}
      </section>}

      {tab === 'Savings coach' && <section className="coach-layout">
        <div className="coach-hero"><div className="coach-icon"><Sparkles size={25}/></div><span className="eyebrow">MONEYMAP COACH · PREVIEW</span><h1>A little guidance<br/>for your <em>next big goal.</em></h1><p>Simple saving ideas based on the records you choose to add to MoneyMap.</p></div>
        <div className="panel coach-panel"><PanelHeading eyebrow="YOUR MONEY SNAPSHOT" title="A few things to notice"/><div className="coach-stat-row"><span>Income recorded this month</span><b>{formatMoney(monthIncome)}</b></div><div className="coach-stat-row"><span>Expenses recorded this month</span><b>{formatMoney(monthExpenses)}</b></div><div className="coach-stat-row"><span>Saved towards goals</span><b>{formatMoney(goalSaved)}</b></div>
          <div className="coach-tip"><Lightbulb size={19}/><div><b>{monthExpenses > monthIncome && monthIncome > 0 ? 'Your spending is higher than recorded income' : monthIncome > 0 ? 'You have started tracking your money' : 'Start with one small step'}</b><p>{monthExpenses > monthIncome && monthIncome > 0 ? 'Review your expense records and look for one flexible cost you could reduce. This is only based on the records entered here.' : monthIncome > 0 ? 'Try setting a weekly savings amount that fits your real budget, then track it consistently.' : 'Add your income and expenses to get more useful money insights.'}</p></div></div>
          <form onSubmit={askCoach} className="coach-ask-form">
            <label htmlFor="coach-question">Ask MoneyMap Coach a question</label>
            <input id="coach-question" value={coachQuestion} onChange={event => setCoachQuestion(event.target.value)} maxLength="500" placeholder="How can I save more each week?" />
            <button className="primary full" disabled={coachBusy || !coachQuestion.trim()}>{coachBusy ? 'Thinking…' : 'Ask MoneyMap Coach'}</button>
          </form>
          {coachAnswer && <div className="coach-tip coach-answer"><Sparkles size={19}/><div><b>Your MoneyMap Coach says</b><p style={{ whiteSpace: 'pre-wrap' }}>{coachAnswer}</p></div></div>}
          <p className="coach-disclaimer">AI suggestions are general education, not professional financial advice. Only a small summary of your MoneyMap totals and goals is sent to the AI service. Never enter bank passwords, PINs or OTPs.</p>
        </div>
      </section>}

      {tab === 'MoneyMap Pro' && <section className="pro-layout">
        <div className="pro-hero"><div className="pro-spark"><Sparkles size={26}/></div><span className="eyebrow">MORE TOOLS FOR YOUR GOALS</span><h1>Make your money<br/><em>go further.</em></h1><p>Get more room to plan, review and build your saving habits.</p><div className="pro-price">₦2,000 <small>/ month</small></div><span className="trial-note">Planned 7-day free trial · Payments not enabled yet</span></div>
        <div className="panel pro-features"><h3>MoneyMap Pro is planned to include</h3>{['Unlimited savings goals','AI Savings Coach','Advanced monthly reports','Personalised saving suggestions','More ways to review your progress'].map(item => <div className="feature" key={item}><span><Check size={14}/></span>{item}</div>)}<div className="coming-soon"><ShieldCheck size={17}/><p><b>Coming soon</b><br/>Subscriptions are not active in this prototype. No payment details are collected and no money will be charged.</p></div></div>
      </section>}

      {tab === 'Settings' && <section className="settings-grid">
        <div className="panel settings-panel"><PanelHeading eyebrow="YOUR DETAILS" title="Profile settings"/><form onSubmit={saveProfile}><label>Display name<input value={settingsName} onChange={e => setSettingsName(e.target.value)} maxLength="80" placeholder="Your name"/></label><label>Email address<input value={session.user.email || ''} disabled/></label><label>Default currency<input value="Nigerian Naira (₦)" disabled/></label><button className="primary" disabled={busy}>Save profile</button></form></div>
        <div className="panel settings-panel"><PanelHeading eyebrow="YOUR ACCOUNT" title="Security & privacy"/><div className="privacy-row"><ShieldCheck size={20}/><p><b>Your records are private</b><br/>Supabase security rules limit access to your own account data.</p></div><div className="privacy-row"><Download size={20}/><p><b>Install MoneyMap</b><br/>Add the app to your device for quick access.</p></div><button className="secondary-button" onClick={installApp}>Install app</button><button className="signout-button" onClick={() => supabase.auth.signOut()}><LogOut size={16}/> Sign out</button></div>
      </section>}

      <footer className="footer"><span>© {new Date().getFullYear()} MoneyMap</span><span>Built for your next little win <span className="heart">♥</span></span></footer>
    </main>

    {modal && <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setModal('') }}>
      <div className="modal"><button className="modal-close" onClick={() => setModal('')} aria-label="Close"><X size={19}/></button>
        <span className="eyebrow">{modal === 'goal' ? 'A NEW SAVINGS JOURNEY' : 'KEEP YOUR RECORDS UP TO DATE'}</span><h3>{modal === 'goal' ? 'Create a savings goal' : 'Add a money record'}</h3>
        <form onSubmit={modal === 'goal' ? addGoal : addTransaction}>
          {modal === 'goal' ? <>
            <label>What are you saving for?<input required maxLength="80" value={goalName} onChange={e => setGoalName(e.target.value)} placeholder="e.g. New laptop"/></label>
            <label>Target amount (₦)<input required type="number" min="1" step="1" value={goalTargetInput} onChange={e => setGoalTargetInput(e.target.value)} placeholder="50000"/></label>
            <label>Target date (optional)<input type="date" min={today()} value={goalDate} onChange={e => setGoalDate(e.target.value)}/></label>
          </> : <>
            <label>Record type<select value={txKind} onChange={e => setTxKind(e.target.value)}><option value="income">Income</option><option value="expense">Expense</option><option value="saving">Savings contribution</option></select></label>
            <label>Amount (₦)<input required type="number" min="1" step="1" value={txAmount} onChange={e => setTxAmount(e.target.value)} placeholder="5000"/></label>
            {txKind === 'saving' && <label>Apply to a goal (optional)<select value={selectedGoal} onChange={e => setSelectedGoal(e.target.value)}><option value="">General savings</option>{goals.map(goal => <option key={goal.id} value={goal.id}>{goal.name}</option>)}</select></label>}
            <label>Category<select value={txCategory} onChange={e => setTxCategory(e.target.value)}>{(txKind === 'income' ? ['Salary','Business','Allowance','Gift','Other'] : txKind === 'saving' ? ['Personal savings','Emergency fund','Goal contribution','Other'] : ['Food','Transport','Bills','Shopping','Education','Health','Entertainment','Other']).map(item => <option key={item}>{item}</option>)}</select></label>
            <label>Date<input required type="date" max={today()} value={txDate} onChange={e => setTxDate(e.target.value)}/></label>
            <label>Note (optional)<input maxLength="240" value={txNote} onChange={e => setTxNote(e.target.value)} placeholder="Add a short note"/></label>
          </>}
          <button className="primary full" disabled={busy}>{busy ? 'Saving…' : modal === 'goal' ? 'Create goal' : 'Save record'}</button>
        </form>
      </div>
    </div>}
  </div>
}

function AuthScreen({ authMode, setAuthMode, email, setEmail, password, setPassword, displayName, setDisplayName, showPassword, setShowPassword, busy, notice, onSubmit, onReset }) {
  return <div className="auth-layout">
    <section className="auth-art"><div className="brand"><div className="brand-mark">M</div><b>MoneyMap</b></div><div className="auth-message"><span className="eyebrow">SMALL STEPS. BIG DREAMS.</span><h1>Make room for<br/><em>what matters.</em></h1><p>A little plan today can bring your goals closer tomorrow.</p></div><div className="auth-art-card"><div className="auth-art-icon"><Target/></div><span>YOUR NEXT GOAL</span><strong>Dream it. Save for it.</strong><div className="fake-progress"><i/></div></div></section>
    <section className="auth-panel"><div className="auth-box"><div className="mobile-brand"><div className="brand-mark">M</div><b>MoneyMap</b></div><span className="eyebrow">{authMode === 'signin' ? 'WELCOME BACK' : 'START YOUR JOURNEY'}</span><h2>{authMode === 'signin' ? 'Good to see you' : 'Create your account'}</h2><p className="muted">Your personal savings journey starts here.</p>
      <form onSubmit={onSubmit}>
        {authMode === 'signup' && <label>Your name<input required maxLength="80" value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="How should we call you?"/></label>}
        <label>Email address<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com"/></label>
        <label>Password<div className="password-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'} required minLength="8" value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters"/><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label="Show or hide password">{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></label>
        {authMode === 'signin' && <button className="forgot-button" type="button" onClick={onReset}>Forgot password?</button>}
        <button className="primary full" disabled={busy}>{busy ? 'Please wait…' : authMode === 'signin' ? 'Sign in' : 'Create account'}<ChevronRight size={18}/></button>
      </form>
      {notice && <div className="notice error">{notice}</div>}
      <p className="switch-auth">{authMode === 'signin' ? 'New to MoneyMap?' : 'Already have an account?'} <button onClick={() => setAuthMode(authMode === 'signin' ? 'signup' : 'signin')}>{authMode === 'signin' ? 'Create an account' : 'Sign in'}</button></p>
      <small className="safe-note"><ShieldCheck size={14}/> Your financial records are private to your account.</small>
    </div></section>
  </div>
}

function PanelHeading({ eyebrow, title, action, onAction }) {
  return <div className="panel-heading"><div><span className="eyebrow">{eyebrow}</span><h3>{title}</h3></div>{action && (typeof action === 'string' ? <button className="text-button" onClick={onAction}>{action}<ChevronRight size={16}/></button> : action)}</div>
}
function Stat({ icon: Icon, label, value, tone, hint }) {
  return <div className="stat-card"><div className={'stat-icon ' + tone}><Icon size={19}/></div><span>{label}</span><strong>{value}</strong><small>{hint}</small></div>
}
function Empty({ icon: Icon, title, text, action }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={24}/></div><h4>{title}</h4><p>{text}</p><button className="secondary-button" onClick={action}><Plus size={16}/> Get started</button></div>
}
function GoalRow({ goal, onDelete, onContribute }) {
  const percent = Math.min(100, Math.round(Number(goal.current_amount_kobo) / Number(goal.target_amount_kobo) * 100))
  return <div className="goal-row"><div className="goal-symbol"><Target size={19}/></div><div className="goal-info"><div className="goal-top"><b>{goal.name}</b><span>{percent}%</span></div><div className="progress"><i style={{ width: percent + '%' }}/></div><small>{formatMoney(goal.current_amount_kobo)} saved of {formatMoney(goal.target_amount_kobo)}{goal.target_date ? ' · Due ' + new Date(goal.target_date + 'T12:00:00').toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</small></div><div className="row-actions">{onContribute && <button className="mini-action" onClick={onContribute} title="Add savings"><Plus size={16}/></button>}{onDelete && <button className="mini-action delete" onClick={onDelete} title="Delete goal"><Trash2 size={15}/></button>}</div></div>
}
function TransactionRow({ item, onDelete }) {
  const positive = item.kind !== 'expense'
  return <div className="transaction-row"><div className={'transaction-icon ' + (positive ? 'positive' : 'negative')}>{item.kind === 'income' ? <ArrowDownLeft size={18}/> : item.kind === 'saving' ? <Target size={17}/> : <ArrowUpRight size={18}/>}</div><div className="transaction-info"><b>{item.category}</b><small>{item.note || item.kind} · {new Date(item.occurred_on + 'T12:00:00').toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}</small></div><strong className={positive ? 'amount-positive' : 'amount-negative'}>{positive ? '+' : '−'}{formatMoney(item.amount_kobo)}</strong>{onDelete && <button className="mini-action delete transaction-delete" onClick={onDelete} title="Delete transaction"><Trash2 size={15}/></button>}</div>
}
