import express from'express';import cors from'cors';import helmet from'helmet';import{rateLimit}from'express-rate-limit';import bcrypt from'bcryptjs';import crypto from'crypto';import{body,validationResult}from'express-validator';import{User,Inventory,Pizza,Order}from'./models/index.js';import{protect,adminOnly,tokenFor}from'./middleware/auth.js';import{sendEmail}from'./services/emailService.js';import getRazorpay from'./config/razorpay.js';import{deductStock}from'./services/inventoryService.js';
import adminRoutes from './routes/admin.js';import accountRoutes from './routes/account.js';
const app=express();app.use(helmet());app.use(cors({origin:process.env.CLIENT_URL||'http://localhost:5173'}));app.use(express.json({limit:'100kb'}));app.get('/api/health',(_,res)=>res.json({ok:true}));const authLimit=rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:true,legacyHeaders:false});const asyncRoute=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);const errors=(req,res)=>{const e=validationResult(req);if(!e.isEmpty())res.status(400).json({message:e.array()[0].msg})};const makeLogin=async(req,res,admin=false)=>{const user=await User.findOne({email:String(req.body.email||'').toLowerCase()}).select('+password');if(!user||!(await bcrypt.compare(req.body.password||'',user.password))||user.role==='admin'!==admin)return res.status(401).json({message:'Email or password is incorrect'});if(!admin&&!user.isEmailVerified)return res.status(403).json({message:'Please verify your email before signing in'});res.json({token:tokenFor(user),user:{id:user.id,name:user.name,email:user.email,role:user.role}})};
app.post('/api/auth/register',authLimit,body('name').trim().notEmpty(),body('email').isEmail(),body('password').isLength({min:8}),asyncRoute(async(req,res)=>{errors(req,res);if(res.headersSent)return;const email=req.body.email.toLowerCase();if(await User.exists({email}))return res.status(409).json({message:'Unable to create account with those details'});const raw=crypto.randomBytes(32).toString('hex'),u=await User.create({name:req.body.name,email,password:await bcrypt.hash(req.body.password,12),emailVerifyToken:crypto.createHash('sha256').update(raw).digest('hex'),emailVerifyExpires:Date.now()+86400000});const url=`${process.env.CLIENT_URL}/verify-email/${raw}`;await sendEmail({to:email,subject:'Verify your Crust & Co. account',text:`Verify your account: ${url}`});res.status(201).json({message:'Check your email for a verification link.'})}));
app.get('/api/auth/verify-email/:token',asyncRoute(async(req,res)=>{const token=crypto.createHash('sha256').update(req.params.token).digest('hex');const user=await User.findOne({emailVerifyToken:token,emailVerifyExpires:{$gt:Date.now()}});if(!user)return res.status(400).json({message:'This verification link is invalid or expired'});user.isEmailVerified=true;user.emailVerifyToken=undefined;user.emailVerifyExpires=undefined;await user.save();res.json({message:'Email verified. You can sign in now.'})}));app.post('/api/auth/login',authLimit,asyncRoute((req,res)=>makeLogin(req,res,false)));app.post('/api/admin/auth/login',authLimit,asyncRoute((req,res)=>makeLogin(req,res,true)));app.post('/api/auth/forgot-password',authLimit,asyncRoute(async(req,res)=>{const user=await User.findOne({email:String(req.body.email||'').toLowerCase()});if(user){const raw=crypto.randomBytes(32).toString('hex');user.resetPasswordToken=crypto.createHash('sha256').update(raw).digest('hex');user.resetPasswordExpires=Date.now()+3600000;await user.save();await sendEmail({to:user.email,subject:'Reset your password',text:`Reset your password: ${process.env.CLIENT_URL}/reset-password/${raw}`})}res.json({message:'If an account exists, a reset link is on its way.'})}));app.post('/api/auth/reset-password/:token',body('password').isLength({min:8}),asyncRoute(async(req,res)=>{errors(req,res);if(res.headersSent)return;const token=crypto.createHash('sha256').update(req.params.token).digest('hex'),user=await User.findOne({resetPasswordToken:token,resetPasswordExpires:{$gt:Date.now()}});if(!user)return res.status(400).json({message:'This reset link is invalid or expired'});user.password=await bcrypt.hash(req.body.password,12);user.resetPasswordToken=undefined;user.resetPasswordExpires=undefined;await user.save();res.json({message:'Password reset. Please sign in.'})}));app.get('/api/auth/me',protect,(req,res)=>res.json({id:req.user.id,name:req.user.name,email:req.user.email,role:req.user.role}));
app.get('/api/pizzas',protect,asyncRoute(async(req,res)=>res.json(await Pizza.find({isActive:true}).populate('base sauce cheese vegetables'))));app.get('/api/options',protect,asyncRoute(async(req,res)=>{const items=await Inventory.find({isActive:true}).select('category name image price quantity');const map={bases:[],sauces:[],cheeses:[],vegetables:[]};for(const i of items){const key={base:'bases',sauce:'sauces',cheese:'cheeses',vegetable:'vegetables'}[i.category];map[key].push({_id:i._id,name:i.name,image:i.image,price:i.price,inStock:i.quantity>0})}res.json(map)}));
async function priceItems(cart){
  if(!Array.isArray(cart)||!cart.length||cart.length>20)throw Object.assign(new Error('Cart is empty or too large'),{status:400});
  const out=[];
  for(const p of cart){
    const qty=Math.max(1,Math.min(20,parseInt(p.quantity)||1));
    if(p.pizzaId){
      if(!/^[a-fA-F0-9]{24}$/.test(String(p.pizzaId)))throw Object.assign(new Error('This menu pizza is unavailable'),{status:400});
      const pizza=await Pizza.findOne({_id:p.pizzaId,isActive:true}).populate('base sauce cheese vegetables');
      if(!pizza||!pizza.base||!pizza.cheese)throw Object.assign(new Error('This menu pizza is unavailable'),{status:404});
      const sauces=pizza.sauce?[pizza.sauce]:[],vegetables=pizza.vegetables||[],recipe=[pizza.base,...sauces,pizza.cheese,...vegetables],ids=recipe.map(item=>item._id),stock=await Inventory.find({_id:{$in:ids},isActive:true});
      if(stock.length!==new Set(ids.map(String)).size)throw Object.assign(new Error('A menu ingredient is unavailable'),{status:409});
      for(const ingredient of stock)if(ingredient.quantity<qty)throw Object.assign(new Error(`${ingredient.name} is out of stock`),{status:409});
      const base=pizza.base,sauce=sauces[0],cheese=pizza.cheese,vegetablePrices=vegetables.map(item=>item.price),recipeTotal=799+base.price+(sauce?.price||0)+cheese.price+vegetablePrices.reduce((sum,price)=>sum+price,0),storedPrice=Number(pizza.price),price=Number.isFinite(storedPrice)&&storedPrice>0?storedPrice:recipeTotal;
      out.push({base:base._id,sauce:sauce?._id,cheese:cheese._id,sauces:sauces.map(item=>item._id),cheeses:[cheese._id],vegetables:vegetables.map(item=>item._id),names:{base:base.name,sauce:sauce?.name,cheese:cheese.name,sauces:sauces.map(item=>item.name),cheeses:[cheese.name],vegetables:vegetables.map(item=>item.name)},prices:{base:base.price,sauce:sauce?.price,cheese:cheese.price,sauces:sauces.map(item=>item.price),cheeses:[cheese.price],vegetables:vegetablePrices},price,quantity:qty});
      continue;
    }
    const sauces=p.sauces??(p.sauce?[p.sauce]:[]),cheeses=p.cheeses??(p.cheese?[p.cheese]:[]),vegetables=p.vegetables||[];
    if(!p.base||sauces.length>2||!cheeses.length||cheeses.length>3||vegetables.length>6)throw Object.assign(new Error('Each pizza needs one base, up to two sauces, one to three cheeses, and up to six toppings'),{status:400});
    const ids=[p.base,...sauces,...cheeses,...vegetables],items=await Inventory.find({_id:{$in:ids},isActive:true});
    if(items.length!==new Set(ids.map(String)).size)throw Object.assign(new Error('A selected ingredient is unavailable'),{status:400});
    const by=Object.fromEntries(items.map(item=>[String(item._id),item]));
    for(const id of ids)if(by[String(id)].quantity<qty)throw Object.assign(new Error(`${by[String(id)].name} is out of stock`),{status:409});
    const base=by[p.base],sauceItems=sauces.map(id=>by[id]),cheeseItems=cheeses.map(id=>by[id]),veg=vegetables.map(id=>by[id]);
    out.push({base:base._id,sauce:sauceItems[0]?._id,cheese:cheeseItems[0]._id,sauces:sauceItems.map(item=>item._id),cheeses:cheeseItems.map(item=>item._id),vegetables:veg.map(item=>item._id),names:{base:base.name,sauce:sauceItems[0]?.name,cheese:cheeseItems[0].name,sauces:sauceItems.map(item=>item.name),cheeses:cheeseItems.map(item=>item.name),vegetables:veg.map(item=>item.name)},prices:{base:base.price,sauce:sauceItems[0]?.price,cheese:cheeseItems[0].price,sauces:sauceItems.map(item=>item.price),cheeses:cheeseItems.map(item=>item.price),vegetables:veg.map(item=>item.price)},price:799+base.price+sauceItems.reduce((sum,item)=>sum+item.price,0)+cheeseItems.reduce((sum,item)=>sum+item.price,0)+veg.reduce((sum,item)=>sum+item.price,0),quantity:qty});
  }
  return out;
}
app.post('/api/orders/summary',protect,asyncRoute(async(req,res)=>{const items=await priceItems(req.body.items);res.json({items,totalAmount:items.reduce((n,p)=>n+p.price*p.quantity,0)})}));

function deliveryFrom(body, user) {
  const input = body || {};
  const delivery = {
    recipient: String(input.recipient || user.name || '').trim(),
    phone: String(input.phone || '').trim(),
    line1: String(input.line1 || '').trim(),
    line2: String(input.line2 || '').trim(),
    city: String(input.city || '').trim(),
    instructions: String(input.instructions || '').trim()
  };
  if (!delivery.recipient || !delivery.phone || !delivery.line1 || !delivery.city) {
    throw Object.assign(new Error('Add a recipient, phone, street address and city'), { status: 400 });
  }
  return delivery;
}

app.post('/api/orders/checkout',protect,asyncRoute(async(req,res)=>{
  const items=await priceItems(req.body.items);
  const totalAmount=items.reduce((sum,item)=>sum+item.price*item.quantity,0);
  const delivery=deliveryFrom(req.body.delivery,req.user);
  const order=await Order.create({user:req.user.id,items,totalAmount,delivery,status:'Awaiting Confirmation',payment:{method:'cash_on_delivery',status:'cod_pending'}});
  req.app.get('io').to('admins').emit('order:new',{orderId:order.id,status:order.status});
  res.status(201).json({orderId:order.id,totalAmount,status:order.status,paymentMethod:'Cash on delivery'});
}));

app.post('/api/orders/razorpay/create',protect,asyncRoute(async(req,res)=>{
  const items=await priceItems(req.body.items);
  const totalAmount=items.reduce((sum,item)=>sum+item.price*item.quantity,0);
  const delivery=deliveryFrom(req.body.delivery,req.user);
  const razorpay=getRazorpay();
  const receipt=`crust-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const paymentOrder=await razorpay.orders.create({
    amount:Math.round(totalAmount*100),
    currency:process.env.RAZORPAY_CURRENCY||'INR',
    receipt
  });
  const order=await Order.create({user:req.user.id,items,totalAmount,delivery,status:'Pending Payment',payment:{method:'razorpay',razorpayOrderId:paymentOrder.id,status:'created'}});
  res.status(201).json({orderId:order.id,razorpayOrderId:paymentOrder.id,amount:paymentOrder.amount,currency:paymentOrder.currency,keyId:process.env.RAZORPAY_KEY_ID});
}));

app.post('/api/orders/verify-payment',protect,asyncRoute(async(req,res)=>{
  const{razorpay_order_id,razorpay_payment_id,razorpay_signature}=req.body;
  if(!razorpay_order_id||!razorpay_payment_id||!razorpay_signature)return res.status(400).json({message:'Payment verification details are incomplete'});
  const order=await Order.findOne({'payment.razorpayOrderId':razorpay_order_id,user:req.user.id});
  if(!order)return res.status(404).json({message:'Order not found'});
  if(order.payment.status==='paid')return res.json({message:'Payment already verified',order});
  const expected=crypto.createHmac('sha256',process.env.RAZORPAY_KEY_SECRET).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest();
  const supplied=Buffer.from(String(razorpay_signature),'hex');
  if(supplied.length!==expected.length||!crypto.timingSafeEqual(expected,supplied))return res.status(400).json({message:'Payment could not be verified'});
  const claimed=await Order.findOneAndUpdate({_id:order._id,'payment.status':'created'},{$set:{'payment.razorpayPaymentId':razorpay_payment_id,'payment.razorpaySignature':razorpay_signature,'payment.status':'paid'}},{new:true});
  if(!claimed){const current=await Order.findById(order._id);if(current?.payment?.status==='paid')return res.json({message:'Payment already verified',order:current});return res.status(409).json({message:'This payment is already being processed or is no longer payable'});}
  try{await deductStock(claimed);}catch(error){
    let refundStatus='failed',refundId;
    try{const refund=await getRazorpay().payments.refund(razorpay_payment_id,{amount:Math.round(claimed.totalAmount*100),notes:{orderId:claimed.id,reason:'Inventory unavailable'}});refundStatus=refund.status==='processed'?'processed':'pending';refundId=refund.id;}
    catch(refundError){console.error('Razorpay refund request failed:',refundError.message);refundStatus='failed';}
    await Order.updateOne({_id:claimed._id,'payment.status':'paid'},{$set:{'payment.status':'failed','payment.refundStatus':refundStatus,'payment.refundId':refundId,status:'Cancelled'}});
    return res.status(409).json({message:refundStatus==='failed'?`${error.message} Automatic refund could not be completed; contact the pizzeria with your payment reference.`:`${error.message} A refund has been ${refundStatus==='processed'?'processed':'requested'}.`});
  }
  claimed.status='Order Received';await claimed.save();
  req.app.get('io').to('admins').emit('order:new',{orderId:claimed.id,status:claimed.status});
  req.app.get('io').to(`user:${claimed.user}`).emit('order:statusUpdated',{orderId:claimed.id,status:claimed.status});
  res.json({message:'Payment verified',order:claimed});
}));
app.get('/api/orders/my',protect,asyncRoute(async(req,res)=>res.json(await Order.find({user:req.user.id,$or:[{'payment.status':'paid'},{'payment.status':'cod_pending'},{status:'Cancelled'}]}).sort({createdAt:-1}))));
app.get('/api/orders/:id',protect,asyncRoute(async(req,res)=>{const o=await Order.findOne({_id:req.params.id,user:req.user.id});if(!o)return res.status(404).json({message:'Order not found'});res.json(o)}));
app.get('/api/admin/inventory',protect,adminOnly,asyncRoute(async(req,res)=>res.json(await Inventory.find().sort({category:1,name:1}))));
app.post('/api/admin/inventory',protect,adminOnly,asyncRoute(async(req,res)=>{const category=String(req.body.category||''),name=String(req.body.name||'').trim(),price=Number(req.body.price),quantity=Number(req.body.quantity??0),threshold=Number(req.body.threshold??process.env.DEFAULT_LOW_STOCK_THRESHOLD??20);if(!['base','sauce','cheese','vegetable'].includes(category)||!name||!Number.isFinite(price)||price<0||!Number.isInteger(quantity)||quantity<0||!Number.isInteger(threshold)||threshold<0)return res.status(400).json({message:'Enter a valid category, name, price, stock and threshold'});const item=await Inventory.create({category,name,image:String(req.body.image||''),price,quantity,threshold});res.status(201).json(item)}));
app.patch('/api/admin/inventory/:id',protect,adminOnly,asyncRoute(async(req,res)=>{const allowed=['quantity','delta','threshold'];if(!allowed.some(key=>req.body[key]!==undefined))return res.status(400).json({message:'Provide a stock quantity, stock adjustment, or threshold'});if(req.body.delta!==undefined){const delta=Number(req.body.delta);if(!Number.isInteger(delta)||!delta)return res.status(400).json({message:'Stock adjustment must be a non-zero whole number'});const filter={_id:req.params.id,...(delta<0?{quantity:{$gte:Math.abs(delta)}}:{})};const item=await Inventory.findOneAndUpdate(filter,{$inc:{quantity:delta}},{new:true,runValidators:true});if(!item){const exists=await Inventory.exists({_id:req.params.id});return res.status(exists?409:404).json({message:exists?'Stock cannot be reduced below zero':'Item not found'});}if(item.quantity>item.threshold&&item.lowStockAlertSent){item.lowStockAlertSent=false;await item.save();}return res.json(item);}const update={};if(req.body.quantity!==undefined){const quantity=Number(req.body.quantity);if(!Number.isInteger(quantity)||quantity<0)return res.status(400).json({message:'Stock must be a whole number of zero or more'});update.quantity=quantity;}if(req.body.threshold!==undefined){const threshold=Number(req.body.threshold);if(!Number.isInteger(threshold)||threshold<0)return res.status(400).json({message:'Threshold must be a whole number of zero or more'});update.threshold=threshold;}const item=await Inventory.findByIdAndUpdate(req.params.id,update,{new:true,runValidators:true});if(!item)return res.status(404).json({message:'Item not found'});if(item.quantity>item.threshold&&item.lowStockAlertSent)item.lowStockAlertSent=false;await item.save();res.json(item)}));
app.get('/api/admin/orders',protect,adminOnly,asyncRoute(async(req,res)=>{const filter={$or:[{'payment.status':'paid'},{'payment.status':'cod_pending'}]};if(req.query.status)filter.status=req.query.status;res.json(await Order.find(filter).populate('user','name email').sort({createdAt:-1}))}));app.patch('/api/admin/orders/:id/status',protect,adminOnly,asyncRoute(async(req,res)=>{const flow=['Awaiting Confirmation','Order Received','In Kitchen','Sent to Delivery','Delivered'],order=await Order.findOne({_id:req.params.id,$or:[{'payment.status':'paid'},{'payment.status':'cod_pending'}]});if(!order)return res.status(404).json({message:'Order not found'});if(flow.indexOf(req.body.status)!==flow.indexOf(order.status)+1)return res.status(400).json({message:'Order status can only move to the next step'});if(order.status==='Awaiting Confirmation'&&req.body.status==='Order Received'){try{await deductStock(order)}catch(e){return res.status(409).json({message:e.message})}}order.status=req.body.status;await order.save();req.app.get('io').to(`user:${order.user}`).emit('order:statusUpdated',{orderId:order.id,status:order.status});res.json(order)}));
app.use('/api/admin',adminRoutes);app.use('/api/account',accountRoutes);
app.use((err,req,res,next)=>{console.error(err);res.status(err.status||500).json({message:err.status?err.message:'Something went wrong. Please try again.'})});export default app;
