import { useEffect, useMemo, useState } from 'react'
import { supabase, isSupabaseConfigured } from './lib/supabase'
import { ArrowDownLeft, ArrowUpRight, Bell, ChevronRight, CircleHelp, Coins, Home, LogOut, Plus, Settings, ShieldCheck, Sparkles, Target, TrendingUp, Wallet, X } from 'lucide-react'

const money = (kobo = 0) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(Number(kobo || 0) / 100)
const today = new Date().toISOString().slice(0, 10)

export default function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('Overview')
  const [goals, setGoals] = useState([])
  const [transactions, setTransactions] = useState([])
  const [modal, setModal] = useState('')
  const [notice, setNotice] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authMode, setAuthMode] = useState('signin')
  const [goalName, setGoalName] = useState('')
  const [goalAmount, setGoalAmount] = useState('')
  const [txKind, setTxKind] = useState('saving')
  const [txAmount, setTxAmount] = useState('')
  const [txCategory, setTxCategory] = useState('Personal')
  const [txNote, setTxNote] = useState('')
  const [selectedGoal, setSelectedGoal] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false) })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => { if (session) loadData() }, [session])

  async function loadData() {
    const [g, t] = await Promise.all([
      supabase.from('savings_goals').select('*').order('created_at', { ascending: false }),
      supabase.from('money_transactions').select('*').order('occurred_on', { ascending: false }).limit(30)
    ])
    if (g.error || t.error) setNotice(g.error?.message || t.error?.message || 'Could not load your records.')
    else { setGoals(g.data || []); setTransactions(t.data || []) }
  }

  async function authenticate(e) {
    e.preventDefault(); setBusy(true); setNotice('')
    const result = authMode === 'signup'
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (result.error) setNotice(result.error.message)
    else if (authMode === 'signup' && !result.data.session) setNotice('Check your email to confirm your account, then sign in.')
  }

  async function addGoal(e) {
    e.preventDefault(); setBusy(true)
    const amount = Math.round(Number(goalAmount) * 100)
    const { error } = await supabase.from('savings_goals').insert({ user_id: session.user.id, name: goalName.trim(), target_amount_kobo: amount })
    setBusy(false)
    if (error) setNotice(error.message)
    else { setGoalName(''); setGoalAmount(''); setModal(''); setNotice('Savings goal created!'); loadData() }
  }

  async function addTransaction(e) {
    e.preventDefault(); setBusy(true)
    const amount = Math.round(Number(txAmount) * 100)
    const result = txKind === 'saving' && selectedGoal
      ? await supabase.rpc('record_goal_contribution', { p_goal_id: selectedGoal, p_amount_kobo: amount, p_note: txNote || null })
      : await supabase.from('money_transactions').insert({ user_id: session.user.id, kind: txKind, amount_kobo: amount, category: txCategory, note: txNote || null, occurred_on: today })
    const error = result.error
    setBusy(false)
    if (error) setNotice(error.message)
    else { setTxAmount(''); setTxNote(''); setSelectedGoal(''); setModal(''); setNotice('Record saved!'); loadData() }
  }

  const totals = useMemo(() => transactions.reduce((a, t) => {
    if (t.kind === 'income') a.income += Number(t.amount_kobo)
    if (t.kind === 'expense') a.expenses += Number(t.amount_kobo)
    if (t.kind === 'saving') a.saved += Number(t.amount_kobo)
    return a
  }, { income: 0, expenses: 0, saved: 0 }), [transactions])
  const totalGoal = goals.reduce((a, g) => a + Number(g.current_amount_kobo), 0)
  const targetTotal = goals.reduce((a, g) => a + Number(g.target_amount_kobo), 0)

  if (loading) return <div className="loading-screen"><div className="brand-mark">M</div><p>Opening MoneyMap…</p></div>

  if (!isSupabaseConfigured) return <div className="setup-screen"><div className="brand-mark">M</div><span className="eyebrow">YOUR MONEY. YOUR GOALS.</span><h1>Welcome to <em>MoneyMap.</em></h1><p>Your friendly space to build better saving habits, track your progress and reach your goals.</p><div className="setup-card"><ShieldCheck size={25}/><h3>Connect your secure workspace</h3><p>The app foundation is ready. Add your Supabase project URL and publishable key to the environment settings to turn on sign-in and personal records.</p><small>Never add a Supabase service-role key to a browser app.</small></div></div>

  if (!session) return <div className="auth-layout"><div className="auth-art"><div className="brand"><div className="brand-mark">M</div><b>MoneyMap</b></div><div><span className="eyebrow">SMALL STEPS. BIG DREAMS.</span><h1>Make room for<br/><em>what matters.</em></h1><p>A little plan today can bring your goals closer tomorrow.</p></div><div className="art-card"><div className="art-icon"><Target/></div><span>YOUR NEXT GOAL</span><strong>Dream it. Save for it.</strong><div className="fake-progress"><i/></div></div></div><div className="auth-panel"><div className="auth-box"><div className="mobile-brand"><div className="brand-mark">M</div><b>MoneyMap</b></div><span className="eyebrow">{authMode === 'signin' ? 'WELCOME BACK' : 'START YOUR JOURNEY'}</span><h2>{authMode === 'signin' ? 'Good to see you' : 'Create your account'}</h2><p className="muted">Your personal savings journey starts here.</p><form onSubmit={authenticate}><label>Email address<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Password<input type="password" required minLength="8" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/></label><button className="primary full" disabled={busy}>{busy ? 'Please wait…' : authMode === 'signin' ? 'Sign in' : 'Create account'} <ChevronRight size={18}/></button></form>{notice && <div className="notice">{notice}</div>}<p className="switch-auth">{authMode === 'signin' ? "New to MoneyMap?" : 'Already have an account?'} <button onClick={()=>{setAuthMode(authMode==='signin'?'signup':'signin');setNotice('')}}>{authMode==='signin'?'Create an account':'Sign in'}</button></p><small className="safe-note"><ShieldCheck size={14}/> Your financial records are private to your account.</small></div></div></div>

  return <div className="app-shell"><aside className="sidebar"><div className="brand"><div className="brand-mark">M</div><b>MoneyMap</b></div><div className="side-label">WORKSPACE</div><nav>{[['Overview',Home],['Savings goals',Target],['Transactions',Wallet],['MoneyMap Pro',Sparkles]].map(([name,Icon])=><button key={name} className={tab===name?'nav-item active':'nav-item'} onClick={()=>setTab(name)}><Icon size={18}/>{name}{name==='MoneyMap Pro'&&<span className="pro-dot"/>}</button>)}</nav><div className="sidebar-bottom"><div className="help-card"><CircleHelp size={18}/><b>Small steps count.</b><p>Every saving habit begins with a first step.</p></div><button className="nav-item" onClick={()=>supabase.auth.signOut()}><LogOut size={18}/> Sign out</button></div></aside><main className="main-content"><header className="topbar"><div><span className="eyebrow">YOUR PERSONAL MONEY SPACE</span><h2>{tab==='Overview'?'Good day':tab}</h2></div><div className="top-actions"><span className="currency-pill">₦ NGN</span><button className="icon-button" aria-label="Notifications"><Bell size={19}/></button><div className="avatar">{(session.user.email||'M')[0].toUpperCase()}</div></div></header>
  {notice&&<div className="notice global-notice">{notice}<button onClick={()=>setNotice('')}><X size={16}/></button></div>}
  {tab==='Overview'&&<><section className="welcome-banner"><div><span className="banner-tag">YOUR SAVINGS JOURNEY</span><h1>Little by little,<br/>you’re getting <em>there.</em></h1><p>Keep showing up for the future you’re building.</p><button className="banner-button" onClick={()=>setModal('goal')}><Plus size={17}/> Create a savings goal</button></div><div className="banner-illustration"><div className="sun"/><div className="coin coin-one">₦</div><div className="coin coin-two">₦</div><div className="plant">✳</div><div className="pot">M</div></div></section><section className="stats-grid"><Stat icon={Wallet} label="Total saved" value={money(totals.saved)} tone="green"/><Stat icon={ArrowDownLeft} label="Income recorded" value={money(totals.income)} tone="blue"/><Stat icon={ArrowUpRight} label="Expenses recorded" value={money(totals.expenses)} tone="orange"/><Stat icon={Target} label="Active goals" value={goals.length} tone="purple"/></section><section className="content-grid"><div className="panel goals-panel"><div className="panel-heading"><div><span className="eyebrow">KEEP MOVING FORWARD</span><h3>Your savings goals</h3></div><button className="text-button" onClick={()=>setTab('Savings goals')}>See all <ChevronRight size={16}/></button></div>{goals.length===0?<Empty icon={Target} title="Your first goal starts here" text="Give your savings a purpose. Create a goal and watch your progress grow." action={()=>setModal('goal')}/>:goals.slice(0,3).map(g=><GoalRow key={g.id} goal={g}/> )}</div><div className="panel snapshot-panel"><div className="panel-heading"><div><span className="eyebrow">A QUICK LOOK</span><h3>Savings snapshot</h3></div><div className="snapshot-icon"><TrendingUp size={18}/></div></div><div className="snapshot-total">{money(totalGoal)}</div><span className="muted">Saved towards your goals</span><div className="snapshot-track"><i style={{width:targetTotal?Math.min(100,totalGoal/targetTotal*100)+'%':'0%'}}/></div><div className="snapshot-foot"><span>{goals.length} goals</span><b>{targetTotal?Math.round(totalGoal/targetTotal*100):0}% progress</b></div><div className="tip-box"><Sparkles size={17}/><p><b>Saving tip</b><br/>Choose a small amount you can save regularly. Consistency matters more than size.</p></div></div></section><section className="panel recent-panel"><div className="panel-heading"><div><span className="eyebrow">YOUR LATEST ACTIVITY</span><h3>Recent transactions</h3></div><button className="text-button" onClick={()=>setTab('Transactions')}>View all <ChevronRight size={16}/></button></div>{transactions.length===0?<p className="muted empty-line">Your recorded activity will appear here.</p>:transactions.slice(0,5).map(t=><TransactionRow key={t.id} item={t}/>)}</section></>}
  {tab==='Savings goals'&&<section className="panel page-panel"><div className="panel-heading"><div><span className="eyebrow">DREAM IT. PLAN IT. SAVE FOR IT.</span><h3>All savings goals</h3></div><button className="primary" onClick={()=>setModal('goal')}><Plus size={17}/> New goal</button></div>{goals.length===0?<Empty icon={Target} title="No goals yet" text="Create your first savings goal to get started." action={()=>setModal('goal')}/>:goals.map(g=><GoalRow key={g.id} goal={g}/>)}</section>}
  {tab==='Transactions'&&<section className="panel page-panel"><div className="panel-heading"><div><span className="eyebrow">MONEY IN MOTION</span><h3>Your transactions</h3></div><button className="primary" onClick={()=>setModal('transaction')}><Plus size={17}/> Add record</button></div>{transactions.length===0?<Empty icon={Wallet} title="No transactions yet" text="Add an income, expense or savings record to see it here." action={()=>setModal('transaction')}/>:transactions.map(t=><TransactionRow key={t.id} item={t}/>)}</section>}
  {tab==='MoneyMap Pro'&&<section className="pro-page"><div className="pro-hero"><div className="pro-spark"><Sparkles size={26}/></div><span className="eyebrow">A LITTLE MORE GUIDANCE</span><h1>Make your money<br/><em>go further.</em></h1><p>Build thoughtful habits with extra tools for your savings journey.</p><div className="price">₦2,000 <small>/ month</small></div><span className="muted">Proposed plan · 7-day free trial planned</span></div><div className="panel pro-features"><h3>MoneyMap Pro includes</h3>{['Unlimited savings goals','AI Savings Coach (planned)','Advanced financial reports (planned)','Personalised saving suggestions (planned)'].map(x=><div className="feature" key={x}><span>✓</span>{x}</div>)}<p className="muted">Subscriptions are not active in this prototype. No payment will be taken.</p></div></section>}
  <footer className="footer"><span>© {new Date().getFullYear()} MoneyMap</span><span>Made for your next little win <span className="heart">♥</span></span></footer></main>
  {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal('')}}><div className="modal"><button className="modal-close" onClick={()=>setModal('')}><X size={19}/></button><span className="eyebrow">{modal==='goal'?'A NEW SAVINGS JOURNEY':'KEEP YOUR RECORDS UP TO DATE'}</span><h3>{modal==='goal'?'Create a savings goal':'Add a transaction'}</h3><form onSubmit={modal==='goal'?addGoal:addTransaction}>{modal==='goal'?<><label>What are you saving for?<input required maxLength="80" value={goalName} onChange={e=>setGoalName(e.target.value)} placeholder="e.g. New laptop"/></label><label>Target amount (₦)<input required type="number" min="1" step="1" value={goalAmount} onChange={e=>setGoalAmount(e.target.value)} placeholder="50000"/></label></>:<><label>Record type<select value={txKind} onChange={e=>setTxKind(e.target.value)}><option value="saving">Savings</option><option value="income">Income</option><option value="expense">Expense</option></select></label><label>Amount (₦)<input required type="number" min="1" step="1" value={txAmount} onChange={e=>setTxAmount(e.target.value)} placeholder="5000"/></label>{txKind==='saving'&&<label>Apply to savings goal (optional)<select value={selectedGoal} onChange={e=>setSelectedGoal(e.target.value)}><option value=''>General savings record</option>{goals.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}<label>Category<select value={txCategory} onChange={e=>setTxCategory(e.target.value)}>{['Personal','Food','Transport','School','Home','Work','Other'].map(c=><option key={c}>{c}</option>)}</select></label><label>Note (optional)<input maxLength="240" value={txNote} onChange={e=>setTxNote(e.target.value)} placeholder="Add a short note"/></label></>}<button className="primary full" disabled={busy}>{busy?'Saving…':modal==='goal'?'Create goal':'Save record'}</button></form></div></div>}</div>
}

function Stat({icon:Icon,label,value,tone}){return <div className="stat-card"><div className={'stat-icon '+tone}><Icon size={19}/></div><span>{label}</span><strong>{value}</strong></div>}
function Empty({icon:Icon,title,text,action}){return <div className="empty-state"><div className="empty-icon"><Icon size={24}/></div><h4>{title}</h4><p>{text}</p><button className="secondary-button" onClick={action}><Plus size={16}/> Get started</button></div>}
function GoalRow({goal}){const percent=Math.min(100,Math.round(Number(goal.current_amount_kobo)/Number(goal.target_amount_kobo)*100));return <div className="goal-row"><div className="goal-symbol"><Target size={19}/></div><div className="goal-info"><div className="goal-top"><b>{goal.name}</b><span>{percent}%</span></div><div className="progress"><i style={{width:percent+'%'}}/></div><small>{money(goal.current_amount_kobo)} saved of {money(goal.target_amount_kobo)}</small></div></div>}
function TransactionRow({item}){const positive=item.kind!=='expense';return <div className="transaction-row"><div className={'transaction-icon '+(positive?'positive':'negative')}>{positive?<ArrowDownLeft size={18}/>:<ArrowUpRight size={18}/>}</div><div className="transaction-info"><b>{item.category}</b><small>{item.note||item.kind} · {item.occurred_on}</small></div><strong className={positive?'amount-positive':'amount-negative'}>{positive?'+':'−'}{money(item.amount_kobo)}</strong></div>}
