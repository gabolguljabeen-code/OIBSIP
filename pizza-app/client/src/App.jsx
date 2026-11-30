import React, { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import toast, { Toaster } from 'react-hot-toast';
import { io } from 'socket.io-client';
import api from './api/client';
import { AuthProvider, useAuth } from './context/AuthContext';

const demoMenu = [
  { name: 'Margherita', description: 'San Marzano tomato, fresh mozzarella, basil', price: 899, cuisine: 'Italian', image: 'https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=1000&q=85', tag: 'A Neapolitan classic' },
  { name: 'Pepperoni Piccante', description: 'Beef pepperoni, mozzarella, oregano, chilli honey', price: 1299, cuisine: 'Italian', image: 'https://images.unsplash.com/photo-1628840042765-356cda07504e?auto=format&fit=crop&w=1000&q=85', tag: 'A little heat' },
  { name: 'Funghi e Tartufo', description: 'Roasted mushrooms, mozzarella, truffle cream', price: 1399, cuisine: 'Italian', image: 'https://images.unsplash.com/photo-1571407970349-bc81e7e96d47?auto=format&fit=crop&w=1000&q=85', tag: 'From the wood oven' },
  { name: 'Quattro Formaggi', description: 'Mozzarella, parmesan, gorgonzola, ricotta', price: 1499, cuisine: 'Italian', image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1000&q=85', tag: 'Four cheeses' },
  { name: 'Garden Party', description: 'Mushroom, capsicum, olives, sweet corn, pesto', price: 1099, cuisine: 'Italian', image: 'https://images.unsplash.com/photo-1593560708920-61dd98c46a4e?auto=format&fit=crop&w=1000&q=85', tag: 'Vegetarian' },
  { name: 'Chicken Fajita', description: 'Fajita-spiced chicken, peppers, red onion, cheddar', price: 1499, cuisine: 'Asian & Fusion', image: 'https://images.unsplash.com/photo-1604382354936-07c5d9983bd3?auto=format&fit=crop&w=1000&q=85', tag: 'Smoky & bold' },
  { name: 'Chicken Tikka', description: 'Tandoori tikka chicken, peppers, onion, mint drizzle', price: 1599, cuisine: 'Asian & Fusion', image: 'https://images.unsplash.com/photo-1571407970349-bc81e7e96d47?auto=format&fit=crop&w=1000&q=85', tag: 'House special' },
  { name: 'Tandoori Paneer', description: 'Charred paneer, tandoori sauce, red onion, coriander', price: 1399, cuisine: 'Asian & Fusion', image: 'https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=1000&q=85', tag: 'Vegetarian' },
  { name: 'Teriyaki Chicken', description: 'Teriyaki chicken, sesame, spring onion', price: 1599, cuisine: 'Asian & Fusion', image: 'https://images.unsplash.com/photo-1628840042765-356cda07504e?auto=format&fit=crop&w=1000&q=85', tag: 'Sweet & savoury' },
  { name: 'Korean Gochujang', description: 'Gochujang chicken, mozzarella, scallions, sesame', price: 1699, cuisine: 'Asian & Fusion', image: 'https://images.unsplash.com/photo-1604382354936-07c5d9983bd3?auto=format&fit=crop&w=1000&q=85', tag: 'A little kick' },
  { name: 'Chilli Paneer', description: 'Crispy chilli paneer, peppers, spring onion', price: 1399, cuisine: 'Asian & Fusion', image: 'https://images.unsplash.com/photo-1593560708920-61dd98c46a4e?auto=format&fit=crop&w=1000&q=85', tag: 'Street-food twist' },
  { name: 'Smoky BBQ Chicken', description: 'BBQ chicken, red onion, smoked mozzarella', price: 1499, cuisine: 'Italian', image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1000&q=85', tag: 'Crowd favourite' }
];

const demoOptions = {
  bases: [['Classic Hand-Stretched',450,'hand-stretched.jfif'],['Crispy Thin Crust',500,'crispy-thin-crust.jpg'],['Whole Wheat',550,'whole-wheat.jfif'],['Cheese Burst',650,'cheese-burst.jfif']],
  sauces: [['San Marzano Tomato',120,'san-marzano-sauce.jfif'],['Spicy Arrabbiata',140,'arrabbiata-sauce.jpg'],['Creamy Garlic',160,'garlic-pizza-sauce.jpg'],['Smoky BBQ',160,'smoky-bbq-sauce.jpg']],
  cheeses: [['Fresh Mozzarella',250,'fresh-mozzarella.jfif'],['Aged Cheddar',280,'aged-cheddar.jfif'],['Four-Cheese Blend',350,'four-cheese-blend.jfif'],['Vegan Cheese',300,'vegan-cheese.jpg']],
  vegetables: [['Fresh Basil',60,'basil-sauce.jpg'],['Roasted Mushrooms',100,'roasted-mushrooms.jfif'],['Sweet Capsicum',80,'sweet-capsicum.jpg'],['Black Olives',90,'black-olives.jfif'],['Red Onion',60,'red-onions.jpg'],['Sweet Corn',80,'sweet-corn.webp'],['Jalapeños',80,'jalapinos.webp'],['Pineapple',90,'pineapples.jfif']]
};
const imageFor = name => {
  const entry = Object.values(demoOptions).flat().find(([label]) => label === name);
  return entry ? `/images/${entry[2]}` : '';
};
const isDemo = () => localStorage.getItem('demoMode') === 'true';
const getDemoOrders = () => { try { return JSON.parse(localStorage.getItem('demoOrders') || '[]'); } catch { return []; } };
const orderName = item => [item.names?.base, ...(item.names?.sauces || (item.names?.sauce ? [item.names.sauce] : [])), ...(item.names?.cheeses || (item.names?.cheese ? [item.names.cheese] : [])), ...(item.names?.vegetables || [])].filter(Boolean).join(' · ');
const money = value => `Rs. ${Number(value || 0).toLocaleString('en-PK')}`;

function Shell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [location.pathname]);
  const navItems = user?.role === 'admin'
    ? [['Brand portal','/admin']]
    : [['Home','/'],['Menu','/menu'],['Build a pizza','/build'],['My orders','/orders']];
  return <div className="site-shell">
    <header className="site-header">
      <Link className="wordmark" to="/" aria-label="Crust and Co. home"><span className="brand-mark">C</span><span>crust<span className="wordmark-amp">&</span>co.<small>ARTISAN PIZZERIA</small></span></Link>
      <button className="mobile-menu" aria-expanded={open} aria-label={open ? 'Close navigation' : 'Open navigation'} onClick={() => setOpen(value => !value)}>{open ? 'Close' : 'Menu'}</button>
      <nav className={open ? 'main-nav nav-open' : 'main-nav'} aria-label="Main navigation">{navItems.map(([label,path]) => <Link key={path} className={location.pathname === path ? 'nav-active' : ''} to={path}>{label}</Link>)}</nav>
      <div className="header-account">{user ? <><span className="account-name">{user.name?.split(' ')[0]}</span><button className="sign-out" onClick={() => { logout(); navigate('/login'); }}>Sign out</button></> : <Link className="sign-in" to="/login">Sign in <span aria-hidden="true">↗</span></Link>}</div>
    </header>
    {children}
    <footer className="site-footer"><div className="footer-main"><div><Link className="wordmark footer-wordmark" to="/"><span className="brand-mark">C</span><span>crust<span className="wordmark-amp">&</span>co.<small>ARTISAN PIZZERIA</small></span></Link><p>Slow dough. Bright ingredients.<br/>A good evening, one slice at a time.</p></div><div className="footer-links"><Link to="/menu">Our menu</Link><Link to="/build">Build a pizza</Link><Link to="/orders">Track an order</Link><Link to="/admin/login">Brand portal</Link></div><div className="footer-address"><span>MADE WITH CARE</span><p>Karachi, Pakistan<br/>Freshly prepared to order</p></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} Crust & Co.</span><span>Good pizza takes its time.</span></div></footer>
  </div>;
}

function SectionTitle({ kicker, title, description, action }) {
  return <div className="section-heading"><div><p className="eyebrow">{kicker}</p><h2>{title}</h2>{description && <p className="section-description">{description}</p>}</div>{action}</div>;
}

function PizzaCard({ pizza, onAdd, featured = false }) {
  const name = pizza.name || 'Pizza';
  const image = pizza.image || pizza.photo || '';
  return <article className={`pizza-card${featured ? ' pizza-featured' : ''}`}>
    <div className="pizza-image-wrap">{image && <img src={image} alt={`${name}, freshly baked pizza`} loading="lazy"/>}<span className="pizza-tag">{pizza.tag || pizza.cuisine || 'Made to order'}</span></div>
    <div className="pizza-card-body"><div className="pizza-card-title"><h3>{name}</h3><strong>{money(pizza.price)}</strong></div><p>{pizza.description || 'A freshly prepared Crust & Co. favourite.'}</p><button className="button button-outline add-button" onClick={onAdd} aria-label={`Add ${name} to your order`}>Add to order <span aria-hidden="true">+</span></button></div>
  </article>;
}

function useMenu() {
  const [items, setItems] = useState([]);
  const [state, setState] = useState('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    if (isDemo()) { setItems(demoMenu); setState('ready'); return () => { current = false; }; }
    api.get('/pizzas').then(({ data }) => { if (!current) return; setItems(data.map(pizza => ({ ...pizza, image: pizza.image || '', tag: 'From our menu' }))); setState('ready'); })
      .catch(error => { if (!current) return; setState(error.response?.status === 404 ? 'empty' : 'error'); });
    return () => { current = false; };
  }, [attempt]);
  return { items, state, retry: () => { setState('loading'); setItems([]); setAttempt(value => value + 1); } };
}

function MenuState({ state, retry }) {
  if (state === 'loading') return <div className="notice" role="status">Loading the menu…</div>;
  if (state === 'error') return <div className="notice notice-error" role="alert"><p>We couldn’t load the current menu.</p><button className="button button-outline" onClick={retry}>Try again</button></div>;
  if (state === 'empty') return <div className="notice"><h3>The menu is being prepared</h3><p>There are no active pizzas available right now. Please check again soon.</p></div>;
  return null;
}

function Home() {
  const { items, state, retry } = useMenu();
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  const demo = isDemo();
  useEffect(() => {
    if (!user) return undefined;
    if (demo) { const refresh = () => setOrders(getDemoOrders().filter(order => order.userEmail === user.email)); refresh(); const timer = setInterval(refresh, 1200); return () => clearInterval(timer); }
    let alive = true;
    const refresh = () => api.get('/orders/my').then(response => { if (alive) setOrders(response.data); }).catch(() => {});
    refresh(); const timer = setInterval(refresh, 15000);
    return () => { alive = false; clearInterval(timer); };
  }, [user?.email]);
  const picks = items.slice(0, 3);
  return <main>
    <section className="hero"><div className="hero-copy"><p className="eyebrow"><span className="eyebrow-rule"/> A NEIGHBOURHOOD PIZZERIA</p><h1>Pizza with<br/><em>a little patience.</em></h1><p className="hero-intro">Good dough can’t be rushed. We give ours time, then top it with honest ingredients and bake it until the edges turn golden.</p><div className="hero-actions"><Link className="button button-primary" to="/menu">Explore the menu <span aria-hidden="true">→</span></Link><Link className="quiet-link" to="/build">Build your own <span aria-hidden="true">↗</span></Link></div><div className="hero-note"><span className="note-rule"/> Hand-stretched · Baked to order</div></div><div className="hero-photo"><img src="https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=1400&q=88" alt="A freshly baked artisan pizza with basil and melted cheese" fetchPriority="high"/><div className="photo-caption"><span>OUR OVEN, YOUR TABLE</span><span>01 / FRESH DAILY</span></div></div></section>
    <section className="intro-strip"><span className="intro-index">01 — OUR WAY</span><p>From the first fold of dough to the final scatter of basil, we keep the craft simple and the flavours generous.</p><Link className="quiet-link" to="/menu">Get to know the menu <span>→</span></Link></section>
    <section className="content-section featured-section"><SectionTitle kicker="FRESH FROM THE OVEN" title={<>A few <em>favourites</em></>} description="A short list of the pies our kitchen loves to make." action={<Link className="quiet-link section-link" to="/menu">View the full menu <span>→</span></Link>}/><MenuState state={state} retry={retry}/>{state === 'ready' && <div className="pizza-grid">{picks.map((pizza,index) => <PizzaCard key={pizza._id || pizza.name} pizza={pizza} featured={index===0} onAdd={() => handleMenuAdd(pizza, user, demo)}/>)}</div>}</section>
    <section className="story-band"><div className="story-photo"><img src="https://images.unsplash.com/photo-1555072956-7758afb20e8f?auto=format&fit=crop&w=1100&q=85" alt="Pizzaiolo shaping fresh pizza dough" loading="lazy"/></div><div className="story-copy"><p className="eyebrow">02 — THE CRUST COMES FIRST</p><h2>Better dough.<br/><em>Better evenings.</em></h2><p>Our approach is rooted in the Italian pizzeria: patient dough, lively sauce, and a hot oven. Then we make room for the flavours you grew up with, too.</p><Link className="button button-light" to="/build">Make it your own <span aria-hidden="true">→</span></Link></div></section>
    <section className="content-section menu-promo"><p className="eyebrow">A TABLE FOR EVERY CRAVING</p><h2>One oven.<br/><em>More than one tradition.</em></h2><div className="promo-columns"><div><span>01 / ITALIAN</span><h3>From Napoli, with care.</h3><p>Tomato, basil, slow-roasted mushrooms and the pleasure of a crisp, blistered edge.</p><Link className="quiet-link" to="/menu">Explore Italian pies →</Link></div><div><span>02 / ASIAN & FUSION</span><h3>A familiar favourite, reimagined.</h3><p>Tikka spices, fajita peppers and bright, savoury combinations from our Karachi kitchen.</p><Link className="quiet-link" to="/menu">Explore fusion pies →</Link></div></div></section>
    {user && <section className="content-section home-orders"><SectionTitle kicker="AT A GLANCE" title={<>Your recent <em>orders</em></>} action={<Link className="quiet-link" to="/orders">All orders →</Link>}/>{orders.length ? orders.slice(0,2).map(order => <OrderCard key={order._id} order={order}/>) : <div className="empty-inline"><p>Your first order is waiting.</p><Link to="/menu">Find your pizza →</Link></div>}</section>}
  </main>;
}

function handleMenuAdd(pizza, user, demo) {
  if (!user) { window.location.assign('/login'); return; }
  if (pizza.base?._id && pizza.cheese?._id) {
    const recipe = { menuPizzaId: pizza._id, base: pizza.base, sauces: pizza.sauce? [pizza.sauce] : [], cheeses: [pizza.cheese], vegetables: pizza.vegetables || [] };
    sessionStorage.setItem('pizza', JSON.stringify(recipe));
    window.location.assign('/summary');
    return;
  }
  if (demo) { toast('Choose your base, sauce, cheese and toppings first.'); window.location.assign('/build'); return; }
  toast.error('This menu item is missing its recipe. Please contact the kitchen.');
}

function Menu() {
  const { items, state } = useMenu();
  const [category, setCategory] = useState('All');
  const { user } = useAuth();
  const categories = ['All', ...new Set(items.map(item => item.cuisine).filter(Boolean))];
  const filtered = category === 'All' ? items : items.filter(item => item.cuisine === category);
  return <main className="page menu-page"><div className="page-intro"><p className="eyebrow">MADE FRESH, ONE PIE AT A TIME</p><h1>The <em>menu.</em></h1><p>Italian favourites and Asian-inspired combinations, prepared to order in our Karachi kitchen.</p></div>
    {state === 'ready' && <div className="filter-bar" role="group" aria-label="Filter pizzas by style">{categories.map(item => <button key={item} className={category === item ? 'filter-active' : ''} onClick={() => setCategory(item)} aria-pressed={category === item}>{item}</button>)}</div>}
    <MenuState state={state} retry={() => window.location.reload()}/>{state === 'ready' && (filtered.length ? <div className="pizza-grid menu-grid">{filtered.map((pizza,index) => <PizzaCard key={pizza._id || pizza.name} pizza={pizza} featured={index===0} onAdd={() => handleMenuAdd(pizza,user,isDemo())}/>)}</div> : <div className="notice">No pizzas in this category just now.</div>)}
  </main>;
}

function Auth({ admin = false }) {
  const [signup,setSignup] = useState(false); const [email,setEmail] = useState(''); const [password,setPassword] = useState(''); const [name,setName] = useState(''); const [busy,setBusy] = useState(false);
  const { login, demoAccounts } = useAuth(); const navigate = useNavigate();
  async function submit(event) { event.preventDefault(); setBusy(true); try { if (signup) { await api.post('/auth/register',{name,email,password}); toast.success('Check your email for a verification link.'); setSignup(false); } else { const account = await login(email,password,admin); navigate(account.role === 'admin' ? '/admin' : '/'); } } catch (error) { toast.error(error.response?.data?.message || error.message || 'Could not continue. Please try again.'); } finally { setBusy(false); } }
  const demos = demoAccounts.filter(account => !admin || account.user.role === 'admin');
  return <main className="auth-page"><div className="auth-photo"><img src="https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=1200&q=88" alt="Fresh pizza from the Crust & Co. oven"/><div className="auth-photo-label">GOOD DOUGH TAKES TIME</div></div><form className="auth-form" onSubmit={submit}><p className="eyebrow">{admin ? 'CRUST & CO. — BRAND PORTAL' : 'WELCOME TO CRUST & CO.'}</p><h1>{admin ? 'Kitchen sign in' : signup ? 'Create your account' : 'Come on in.'}</h1><p className="auth-description">{admin ? 'Manage incoming orders and kitchen stock.' : signup ? 'Create an account to build a pizza and follow your order.' : 'Sign in to find your next favourite pizza.'}</p>{signup && <label>Your name<input required autoComplete="name" value={name} onChange={event=>setName(event.target.value)} placeholder="Your name"/></label>}<label>Email address<input type="email" required autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)} placeholder="you@example.com"/></label><label>Password<input type="password" required minLength="8" autoComplete={signup?'new-password':'current-password'} value={password} onChange={event=>setPassword(event.target.value)} placeholder="At least 8 characters"/></label><button className="button button-primary button-wide" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'} <span aria-hidden="true">→</span></button>
    {!signup && <div className="demo-box"><p>DEMO ACCESS · THIS BROWSER</p>{demos.map(account=><button type="button" key={account.email} className="demo-access" onClick={()=>{setEmail(account.email);setPassword(account.password);}}><span>{account.label}</span><small>{account.email}<br/>{account.password}</small></button>)}<small>Demo orders are stored locally in this browser.</small></div>}
    <div className="auth-links">{!admin && <button type="button" className="text-button" onClick={()=>setSignup(value=>!value)}>{signup ? 'Already registered? Sign in' : 'New here? Create an account'}</button>}{!signup && !admin && <Link to="/forgot-password">Forgot password?</Link>}<Link to={admin?'/login':'/admin/login'}>{admin?'Customer sign in':'Brand portal sign in →'}</Link></div>
  </form></main>;
}

function Builder() {
  const [step,setStep] = useState(0); const [options,setOptions] = useState(null); const [loadError,setLoadError] = useState(''); const [choices,setChoices] = useState({sauces:[],cheeses:[],vegetables:[]});
  const [quantity,setQuantity] = useState(1); const navigate = useNavigate(); const demo = isDemo();
  const fields = ['bases','sauces','cheeses','vegetables']; const titles = ['Choose your crust','Choose your sauces','Choose your cheeses','Top it your way']; const labels=['Crust','Sauces','Cheese','Toppings'];
  useEffect(()=>{ let active=true; if(demo){const local=Object.fromEntries(Object.entries(demoOptions).map(([key,items])=>[key,items.map(([name,price,file],i)=>({_id:`demo-${key}-${i}`,name,price,inStock:true,image:`/images/${file}`}))]));setOptions(local);return()=>{active=false;};} api.get('/options').then(response=>{if(active)setOptions(response.data);}).catch(error=>{if(active)setLoadError(error.response?.data?.message||'We couldn’t load today’s ingredients.');});return()=>{active=false;}; },[]);
  const selection=step===0?choices.base:choices[fields[step]]||[];
  const items=options?.[fields[step]]||[];
  const picked=[choices.base,...choices.sauces,...choices.cheeses,...choices.vegetables].filter(Boolean);
  const estimate=(799+picked.reduce((sum,item)=>sum+Number(item.price||0),0))*quantity;
  const limit=step===1?2:step===2?3:6;
  function select(item){ if(step===0){setChoices(current=>({...current,base:item}));return;} const field=fields[step];setChoices(current=>{const selected=current[field]||[];if(selected.some(choice=>choice._id===item._id))return{...current,[field]:selected.filter(choice=>choice._id!==item._id)};if(selected.length>=limit){toast(`Choose up to ${limit} ${labels[step].toLowerCase()}.`);return current;}return{...current,[field]:[...selected,item]};}); }
  function save(nextChoices=choices){sessionStorage.setItem('pizza',JSON.stringify({...nextChoices,quantity}));navigate('/summary');}
  function skip(){if(step===1){setChoices(current=>({...current,sauces:[]}));setStep(2);}else{const nextChoices={...choices,vegetables:[]};setChoices(nextChoices);save(nextChoices);}}
  if(loadError&&!options) return <main className="page"><p className="eyebrow">BUILD YOUR PIZZA</p><h1>Choose every <em>detail.</em></h1><div className="notice notice-error" role="alert"><p>{loadError}</p><button className="button button-outline" onClick={()=>window.location.reload()}>Try again</button></div></main>;
  return <main className="page builder-page"><div className="builder-head"><p className="eyebrow">YOUR PIZZA, YOUR CALL</p><h1>Make it <em>yours.</em></h1><p>Choose your crust, layer on the flavours, and we’ll make it fresh.</p></div><div className="builder-layout"><section className="builder-main"><div className="stepper" aria-label="Pizza builder steps">{labels.map((label,index)=><button type="button" key={label} className={index===step?'step-current':index<step?'step-done':''} onClick={()=>index<step&&setStep(index)} aria-current={index===step?'step':undefined}><span>{index<step?'✓':`0${index+1}`}</span>{label}</button>)}</div><div className="builder-section-title"><div><p className="eyebrow">STEP 0{step+1} / 04</p><h2>{titles[step]}</h2><p>{step===0?'Choose one base.':step===1?'Choose up to two sauces, or skip this step.':step===2?'Choose up to three cheeses.':`Choose up to six toppings. ${choices.vegetables.length}/${limit} selected.`}</p></div></div>
    {!options ? <div className="notice" role="status">Loading fresh ingredients…</div> : items.length ? <div className="option-grid">{items.map(item=>{const selected=step===0?selection?._id===item._id:selection.some(value=>value._id===item._id);return <button type="button" disabled={!item.inStock} className={`option-card${selected?' option-selected':''}`} key={item._id} onClick={()=>select(item)} aria-pressed={selected}>{(item.image||imageFor(item.name))&&<img src={item.image||imageFor(item.name)} alt={item.name} loading="lazy"/>}<span className="option-info"><strong>{item.name}</strong><small>{item.inStock?`+ ${money(item.price)}`:'Currently unavailable'}</small></span><span className="option-select-indicator">{selected?'✓':'+'}</span></button>;})}</div> : <div className="notice"><p>No {labels[step].toLowerCase()} are available right now.</p>{step===1||step===3?<button className="text-button" onClick={skip}>Skip this step →</button>:null}</div>}
    <div className="builder-controls"><button className="button button-outline" disabled={step===0} onClick={()=>setStep(value=>value-1)}>← Back</button><div>{(step===1||step===3)&&<button className="button button-text" onClick={skip}>Skip {step===1?'sauce':'toppings'} →</button>}<button className="button button-primary" disabled={!options||step===0&&!choices.base||step===2&&!choices.cheeses.length} onClick={()=>step<3?setStep(value=>value+1):save()}>{step===3?'Review pizza':'Continue'} <span aria-hidden="true">→</span></button></div></div></section>
    <aside className="build-aside"><p className="eyebrow">YOUR PIZZA SO FAR</p><div className="aside-list">{picked.length?picked.map(item=><div key={item._id}><span>{item.name}</span><small>{money(item.price)}</small></div>):<p>Choose a crust to get started.</p>}</div><div className="quantity-control"><span>Quantity</span><div><button aria-label="Remove one pizza" onClick={()=>setQuantity(value=>Math.max(1,value-1))}>−</button><strong>{quantity}</strong><button aria-label="Add one pizza" onClick={()=>setQuantity(value=>Math.min(20,value+1))}>+</button></div></div><div className="estimate-total"><span>Current estimate</span><strong>{money(estimate)}</strong></div><small className="estimate-note">Final price confirmed from the kitchen before checkout.</small></aside></div></main>;
}

function Summary() {
  let pizza={}; try { pizza=JSON.parse(sessionStorage.getItem('pizza')||'{}'); } catch { pizza={}; }
  const [quantity,setQuantity]=useState(pizza.quantity||1); const [total,setTotal]=useState(null); const [loading,setLoading]=useState(false); const [pricingError,setPricingError]=useState(''); const [priceAttempt,setPriceAttempt]=useState(0); const navigate=useNavigate(); const {user}=useAuth(); const demo=isDemo();
  const choices=[pizza.base,...(pizza.sauces||[]),...(pizza.cheeses||[]),...(pizza.vegetables||[])].filter(Boolean);
  const localTotal=(799+choices.reduce((sum,item)=>sum+Number(item.price||0),0))*quantity;
  useEffect(()=>{if(!pizza.base||!pizza.cheeses?.length)return;let active=true;setPricingError('');if(demo){setTotal(localTotal);return()=>{active=false;};}const item=pizza.menuPizzaId?{pizzaId:pizza.menuPizzaId,quantity}:{base:pizza.base._id,sauces:(pizza.sauces||[]).map(option=>option._id),cheeses:pizza.cheeses.map(option=>option._id),vegetables:(pizza.vegetables||[]).map(option=>option._id),quantity};api.post('/orders/summary',{items:[item]}).then(response=>{if(active)setTotal(response.data.totalAmount);}).catch(error=>{if(active){setPricingError(error.response?.data?.message||'The kitchen could not confirm the price. Please try again.');setTotal(null);}});return()=>{active=false;};},[quantity,priceAttempt]);
  async function place(){setLoading(true);try{if(!pizza.base||!pizza.cheeses?.length){toast.error('Please choose a base and at least one cheese.');navigate('/build');return;}if(demo){const orders=getDemoOrders();const order={_id:`DEMO-${Date.now()}`,user:{name:user?.name,email:user?.email},userEmail:user?.email,items:[{names:{base:pizza.base.name,sauces:(pizza.sauces||[]).map(item=>item.name),cheeses:pizza.cheeses.map(item=>item.name),vegetables:(pizza.vegetables||[]).map(item=>item.name)},quantity,price:localTotal/quantity}],totalAmount:localTotal,status:'Awaiting Confirmation',payment:{method:'cash_on_delivery',status:'cod_pending'},createdAt:new Date().toISOString()};orders.unshift(order);localStorage.setItem('demoOrders',JSON.stringify(orders));toast.success('Order sent to the brand for confirmation.');navigate('/orders');return;}const item=pizza.menuPizzaId?{pizzaId:pizza.menuPizzaId,quantity}:{base:pizza.base._id,sauces:(pizza.sauces||[]).map(option=>option._id),cheeses:pizza.cheeses.map(option=>option._id),vegetables:(pizza.vegetables||[]).map(option=>option._id),quantity};const response=await api.post('/orders/checkout',{items:[item]});toast.success(`Order ${response.data.orderId?.slice(-6)||''} sent for confirmation.`);navigate('/orders');}catch(error){toast.error(error.response?.data?.message||'Could not place the order. Please try again.');}finally{setLoading(false);}}
  if(!pizza.base)return <main className="page"><p className="eyebrow">YOUR ORDER</p><h1>Nothing in the <em>oven yet.</em></h1><p>Build a pizza or choose one from the menu to continue.</p><Link className="button button-primary" to="/build">Build a pizza →</Link></main>;
  return <main className="page summary-page"><div className="page-intro"><p className="eyebrow">ONE LAST LOOK</p><h1>Your <em>creation.</em></h1><p>We prepare every pizza after your order is confirmed.</p></div><div className="summary-layout"><div className="summary-image"><img src="https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=1300&q=88" alt="Fresh artisan pizza ready to bake"/><span>MADE FRESH TO ORDER</span></div><section className="summary-panel"><p className="eyebrow">PIZZA DETAILS</p><h2>Made your way</h2><div className="summary-items">{choices.map(item=><div key={item._id||item.name}><span>{item.name}</span><span>{money(item.price)}</span></div>)}</div><div className="summary-quantity"><span>Quantity</span><div><button aria-label="Remove one pizza" onClick={()=>setQuantity(value=>{const next=Math.max(1,value-1);sessionStorage.setItem('pizza',JSON.stringify({...pizza,quantity:next}));return next;})}>−</button><strong>{quantity}</strong><button aria-label="Add one pizza" onClick={()=>setQuantity(value=>{const next=Math.min(20,value+1);sessionStorage.setItem('pizza',JSON.stringify({...pizza,quantity:next}));return next;})}>+</button></div></div><div className="summary-total"><span>{demo?'Total estimate':'Order total'}</span><strong>{total===null?'—':money(total)}</strong></div>{pricingError&&<div className="inline-error" role="alert">{pricingError}<button className="text-button" onClick={()=>{setTotal(null);setPricingError('');setPriceAttempt(value=>value+1);}}>Retry price check</button></div>}<button className="button button-primary button-wide" disabled={loading||total===null||Boolean(pricingError)} onClick={place}>{loading?'Sending order…':'Place cash-on-delivery order'} <span aria-hidden="true">→</span></button><p className="payment-note">Cash on delivery · The brand will confirm your order</p></section></div></main>;
}

const statusSteps=[['Awaiting Confirmation','Pending'],['Order Received','Confirmed'],['In Kitchen','Preparing'],['Sent to Delivery','Out for delivery'],['Delivered','Delivered']];
function OrderCard({order}) {
  const stageIndex=statusSteps.findIndex(([raw])=>raw===order.status); const itemCount=order.items?.reduce((sum,item)=>sum+(item.quantity||1),0)||1;
  const description=order.items?.map(orderName).filter(Boolean).join(' / ')||'Custom pizza';
  const created=order.createdAt?new Date(order.createdAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Date unavailable';
  const rawMethod=order.payment?.method; const payment=rawMethod==='cash_on_delivery'||rawMethod==='Cash on delivery'?'Cash on delivery':'Online payment';
  return <article className="order-card"><div className="order-top"><div><p className="eyebrow">ORDER #{String(order._id||'').slice(-6).toUpperCase()}</p><p className="order-date">{created}</p></div><span className={`status-pill status-${String(order.status).toLowerCase().replaceAll(' ','-')}`}>{statusSteps.find(([raw])=>raw===order.status)?.[1]||order.status}</span></div><div className="order-summary-line"><div><h3>{itemCount} {itemCount===1?'pizza':'pizzas'}</h3><p>{description}</p></div><strong>{money(order.totalAmount)}</strong></div><div className="order-meta"><span>{payment}</span><span>{order.payment?.status==='cod_pending'?'Pay when delivered':order.payment?.status||''}</span></div>{order.status==='Cancelled'?<p className="cancelled-note">This order was cancelled.</p>:<div className="order-progress" aria-label={`Order progress: ${statusSteps[Math.max(0,stageIndex)]?.[1]||order.status}`}>{statusSteps.map(([raw,label],index)=><div key={raw} className={`${index<=stageIndex?'progress-complete':''}${index===stageIndex?' progress-current':''}`}><span>{index<stageIndex?'✓':index+1}</span><small>{label}</small></div>)}</div>}</article>;
}

function Orders() {
  const [orders,setOrders]=useState([]);const [state,setState]=useState('loading');const {user}=useAuth();const demo=isDemo();
  useEffect(()=>{if(demo){const refresh=()=>{setOrders(getDemoOrders().filter(order=>order.userEmail===user?.email));setState('ready');};refresh();const timer=setInterval(refresh,1000);return()=>clearInterval(timer);}let active=true;const refresh=()=>api.get('/orders/my').then(response=>{if(active){setOrders(response.data);setState('ready');}}).catch(()=>{if(active)setState('error');});refresh();const timer=setInterval(refresh,10000);const socket=io(import.meta.env.VITE_SOCKET_URL||'http://localhost:5000',{auth:{token:localStorage.getItem('token')}});socket.on('order:statusUpdated',event=>{setOrders(current=>current.map(order=>order._id===event.orderId?{...order,status:event.status}:order));});return()=>{active=false;clearInterval(timer);socket.disconnect();};},[user?.email]);
  return <main className="page orders-page"><div className="page-intro"><p className="eyebrow">FROM OUR OVEN TO YOUR DOOR</p><h1>My <em>orders.</em></h1><p>Follow every step from the kitchen to your table.</p></div>{state==='loading'?<div className="notice" role="status">Loading your orders…</div>:state==='error'?<div className="notice notice-error" role="alert"><p>We couldn’t load your orders right now.</p><button className="button button-outline" onClick={()=>window.location.reload()}>Try again</button></div>:orders.length?<div className="order-list">{orders.map(order=><OrderCard key={order._id} order={order}/>)}</div>:<div className="empty-state"><span className="empty-index">01 / YOUR FIRST PIE</span><h2>No orders yet.</h2><p>There’s a place at the table for you.</p><Link className="button button-primary" to="/menu">Explore the menu →</Link></div>}</main>;
}

function Admin() {
  const [orders,setOrders]=useState([]);const [inventory,setInventory]=useState([]);const [tab,setTab]=useState('orders');const [state,setState]=useState('loading');const [busyId,setBusyId]=useState('');const demo=isDemo();
  async function load(){if(demo){setOrders(getDemoOrders());setInventory([]);setState('ready');return;}setState('loading');try{const [orderResponse,stockResponse]=await Promise.all([api.get('/admin/orders'),api.get('/admin/inventory')]);setOrders(orderResponse.data);setInventory(stockResponse.data);setState('ready');}catch(error){setState('error');toast.error(error.response?.data?.message||'Could not load the brand dashboard.');}}
  useEffect(()=>{load();if(demo)return undefined;const socket=io(import.meta.env.VITE_SOCKET_URL||'http://localhost:5000',{auth:{token:localStorage.getItem('token')}});socket.on('order:new',load);return()=>socket.disconnect();},[]);
  async function advance(order){const flow=['Awaiting Confirmation','Order Received','In Kitchen','Sent to Delivery','Delivered'];const status=flow[flow.indexOf(order.status)+1];if(!status)return;setBusyId(order._id);try{if(demo){const all=getDemoOrders().map(item=>item._id===order._id?{...item,status}:item);localStorage.setItem('demoOrders',JSON.stringify(all));setOrders(all);toast.success(status==='Order Received'?'Order confirmed for the customer.':`Order marked ${status.toLowerCase()}.`);}else{await api.patch(`/admin/orders/${order._id}/status`,{status});await load();toast.success(status==='Order Received'?'Order confirmed for the customer.':`Order marked ${status.toLowerCase()}.`);}}catch(error){toast.error(error.response?.data?.message||'Could not update this order.');}finally{setBusyId('');}}
  async function editInventory(item,field){const label=field==='quantity'?'quantity':'low-stock threshold';const value=window.prompt(`Set ${label} for ${item.name}`,item[field]);if(value===null)return;const amount=Number(value);if(!Number.isInteger(amount)||amount<0){toast.error('Enter a whole number of zero or more.');return;}try{await api.patch(`/admin/inventory/${item._id}`,{[field]:amount});await load();toast.success('Inventory updated.');}catch(error){toast.error(error.response?.data?.message||'Could not update inventory.');}}
  const nextStatus=order=>({ 'Awaiting Confirmation':'Confirm order', 'Order Received':'Start preparing', 'In Kitchen':'Send for delivery', 'Sent to Delivery':'Mark delivered' })[order.status];
  return <main className="page admin-page"><div className="page-intro admin-intro"><p className="eyebrow">CRUST & CO. · BRAND PORTAL</p><h1>Kitchen <em>dashboard.</em></h1><p>Manage incoming orders, confirmations and ingredient stock.</p></div>{demo&&<div className="demo-notice">Demo mode — customer demo orders from this browser appear here.</div>}<div className="admin-tabs" role="tablist"><button role="tab" aria-selected={tab==='orders'} className={tab==='orders'?'tab-active':''} onClick={()=>setTab('orders')}>Orders <span>{orders.length}</span></button><button role="tab" aria-selected={tab==='inventory'} className={tab==='inventory'?'tab-active':''} onClick={()=>setTab('inventory')}>Inventory</button></div>
    {state==='loading'?<div className="notice">Loading brand records…</div>:state==='error'?<div className="notice notice-error"><p>Couldn’t load the brand records.</p><button className="button button-outline" onClick={load}>Try again</button></div>:tab==='orders'?<div className="admin-orders">{orders.length?orders.map(order=><article className="admin-order" key={order._id}><div className="admin-order-primary"><p className="eyebrow">ORDER #{String(order._id).slice(-6).toUpperCase()} · {new Date(order.createdAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}</p><h2>{order.user?.name||order.user?.email||order.userEmail||'Customer'}</h2><p>{order.items?.map(orderName).filter(Boolean).join(' / ')||'Custom pizza'}</p></div><div className="admin-order-total"><strong>{money(order.totalAmount)}</strong><small>Cash on delivery</small></div><div className="admin-order-action"><span className="status-pill">{order.status}</span>{nextStatus(order)&&<button className="button button-primary" disabled={busyId===order._id} onClick={()=>advance(order)}>{busyId===order._id?'Updating…':nextStatus(order)} →</button>}</div></article>):<div className="empty-state"><h2>No incoming orders.</h2><p>New customer orders will appear here.</p></div>}</div>:demo?<div className="notice"><p>The live ingredient inventory is available when the brand API is connected.</p></div>:<div className="inventory-table-wrap"><table className="inventory-table"><thead><tr><th>Ingredient</th><th>Type</th><th>On hand</th><th>Low-stock level</th><th>Availability</th><th>Manage</th></tr></thead><tbody>{inventory.map(item=><tr key={item._id}><td>{item.name}</td><td>{item.category}</td><td>{item.quantity}</td><td>{item.threshold}</td><td><span className={item.quantity<item.threshold?'stock-low':'stock-good'}>{item.quantity<item.threshold?'Low':'In stock'}</span></td><td><button className="text-button" onClick={()=>editInventory(item,'quantity')}>Update stock</button><button className="text-button" onClick={()=>editInventory(item,'threshold')}>Set alert</button></td></tr>)}</tbody></table>{!inventory.length&&<div className="notice">No inventory records have been added.</div>}</div>}</main>;
}

function ForgotPassword(){const[done,setDone]=useState(false);const[error,setError]=useState('');async function submit(event){event.preventDefault();try{const data=new FormData(event.currentTarget);await api.post('/auth/forgot-password',{email:data.get('email')});setDone(true);}catch(e){setError(e.response?.data?.message||'We could not process that request.');}}return <main className="page narrow-page"><p className="eyebrow">ACCOUNT HELP</p><h1>Forgot your <em>password?</em></h1>{done?<div className="notice">If an account exists, a reset link is on its way.</div>:<form className="simple-form" onSubmit={submit}><label>Email address<input type="email" name="email" required autoComplete="email"/></label>{error&&<p role="alert" className="inline-error">{error}</p>}<button className="button button-primary">Send reset link →</button></form>}</main>;}
function VerifyEmail(){const{token}=useParams();const[message,setMessage]=useState('Checking your email link…');useEffect(()=>{api.get(`/auth/verify-email/${token}`).then(response=>setMessage(response.data.message)).catch(error=>setMessage(error.response?.data?.message||'This link could not be verified.'));},[token]);return <main className="page narrow-page"><p className="eyebrow">ACCOUNT VERIFICATION</p><h1>Email <em>check.</em></h1><p>{message}</p><Link className="button button-primary" to="/login">Continue to sign in →</Link></main>;}
function ResetPassword(){const{token}=useParams();const[message,setMessage]=useState('');const[error,setError]=useState('');async function submit(event){event.preventDefault();try{const data=new FormData(event.currentTarget);const response=await api.post(`/auth/reset-password/${token}`,{password:data.get('password')});setMessage(response.data.message);setError('');}catch(e){setError(e.response?.data?.message||'Unable to reset password.');}}return <main className="page narrow-page"><p className="eyebrow">ACCOUNT HELP</p><h1>Choose a new <em>password.</em></h1><form className="simple-form" onSubmit={submit}><label>New password<input type="password" name="password" minLength="8" required autoComplete="new-password"/></label><button className="button button-primary">Update password →</button>{message&&<p>{message}</p>}{error&&<p role="alert" className="inline-error">{error}</p>}</form></main>;}

function AppRoutes(){const{user}=useAuth();const customer=user?.role==='customer'||user?.role==='user';return <Shell><Routes><Route path="/" element={!user?<Auth/>:user.role==='admin'?<Navigate to="/admin" replace/>:<Home/>}/><Route path="/menu" element={!user?<Auth/>:user.role==='admin'?<Navigate to="/admin" replace/>:<Menu/>}/><Route path="/build" element={customer?<Builder/>:<Auth/>}/><Route path="/summary" element={customer?<Summary/>:<Auth/>}/><Route path="/login" element={<Auth/>}/><Route path="/register" element={<Auth/>}/><Route path="/verify-email/:token" element={<VerifyEmail/>}/><Route path="/reset-password/:token" element={<ResetPassword/>}/><Route path="/admin/login" element={<Auth admin/>}/><Route path="/admin" element={user?.role==='admin'?<Admin/>:<Auth admin/>}/><Route path="/orders" element={customer?<Orders/>:<Auth/>}/><Route path="/forgot-password" element={<ForgotPassword/>}/><Route path="*" element={<Navigate to={user?.role==='admin'?'/admin':user?'/':'/login'} replace/>}/></Routes></Shell>;}
export default function App(){return <AuthProvider><Toaster position="top-center" toastOptions={{style:{background:'#29241f',color:'#fffaf2'}}}/><AppRoutes/></AuthProvider>;}
