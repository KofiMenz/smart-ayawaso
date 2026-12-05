import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  SafeAreaView, View, Text, ScrollView, TouchableOpacity, TextInput,
  StyleSheet, StatusBar, Alert, Modal, BackHandler, Image, useWindowDimensions, Animated, Easing
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";

const C = { navy:"#101D35", navy2:"#182A49", gold:"#D5A84B", bg:"#F3F5F8", white:"#FFFFFF", ink:"#17243A", muted:"#718096", line:"#E5E9F0", green:"#18845B", red:"#C64C4C", blue:"#3975B8" };
const GH = { red:"#CE1126", gold:"#FCD116", green:"#006B3F" };
const ADINKRA = [
  { label:"Gye Nyame", src: require("./assets/adinkra/gye-nyame.png") },
  { label:"Krapa", src: require("./assets/adinkra/krapa.png") },
  { label:"Mako", src: require("./assets/adinkra/mako.png") },
  { label:"Duafe", src: require("./assets/adinkra/duafe.png") },
  { label:"Wawa Aba", src: require("./assets/adinkra/wawa-aba.png") },
];

const API_URL = process.env.EXPO_PUBLIC_API_URL || "http://192.168.1.105:4001";
let authToken = null;
const STAFF_ROLES = ["SUPER_ADMIN","ASSEMBLY_ADMIN","FINANCE","REVENUE_OFFICER","SANITATION_OFFICER"];
const ISSUE_EDIT_ROLES = ["SUPER_ADMIN","ASSEMBLY_ADMIN","FIELD_OFFICER","SANITATION_OFFICER"];
const SCHED_EDIT_ROLES = ["SUPER_ADMIN","ASSEMBLY_ADMIN","SANITATION_OFFICER","ASSEMBLY_MEMBER"];

async function api(path, opts = {}) {
  const res = await fetch(API_URL + path, {
    method: opts.method || "GET",
    headers: { "Content-Type": "application/json", ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `Request failed (${res.status})`); e.status = res.status; throw e; }
  return data;
}
const fmtDate = (iso) => { try { return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); } catch { return ""; } };
const ISSUE_STATUS = { OPEN: "Open", ASSIGNED: "Assigned", RESOLVED: "Resolved", CLOSED: "Resolved" };
const DEMO_STATUS = { Open: "OPEN", Assigned: "ASSIGNED", Resolved: "RESOLVED" };
const mapIssue = (i) => ({ id: i.id, ref: i.reference, title: i.title, description: i.description || "", area: i.area, status: ISSUE_STATUS[i.status] || i.status, date: fmtDate(i.createdAt), photo: i.photoUrl || null, coords: i.latitude != null ? { latitude: i.latitude, longitude: i.longitude } : null, assignee: i.assignedTo || null });
const mapBill = (b) => ({ id: b.id, ref: b.reference, holder: b.account?.name || "", category: b.category, period: b.dueDate ? String(new Date(b.dueDate).getFullYear()) : "—", amount: (b.amountPesewas || 0) / 100, status: b.status === "PAID" ? "Paid" : "Due", account: b.account?.accountNo || null, description: b.description || "", paidAt: b.paidAt });
const mapAccount = (a) => ({ id: a.accountNo, accountDbId: a.id, name: a.name, type: a.type === "BUSINESS" ? "Registered business" : "Resident", tin: "", phone: a.phone || "—", email: a.email || "—", area: a.area || "—", since: a.createdAt ? String(new Date(a.createdAt).getFullYear()) : "—", raw: a });
const mapPoll = (p) => { if (!p) return null; const idx = p.options.findIndex(o => o.id === p.myVote); return { id: p.id, question: p.question, options: p.options.map(o => ({ id: o.id, label: o.label, votes: o.votes })), voted: idx >= 0 ? idx : null }; };
const mapOfficer = (o) => ({ id: o.id, name: o.name, role: "Field Officer", area: o.area || "—", openTasks: o.openTasks || 0, unread: o.unread || 0 });
const mapNotif = (n, name) => ({ id: n.id, title: n.title, body: n.body, time: fmtDate(n.createdAt), read: n.read, officer: name || "Me" });
const deriveRole = (u, accountType) => {
  if (!u) return "citizen";
  if (STAFF_ROLES.includes(u.role)) return "admin";
  if (u.role === "FIELD_OFFICER") return "officer";
  if (accountType === "BUSINESS") return "business";
  return "citizen";
};
const settle = (p, fallback) => p.then(r => r).catch(() => fallback);

const initialIssues = [
  {id:1,title:"Blocked drainage",area:"Nima East",status:"Open",date:"Today"},
  {id:2,title:"Streetlight not working",area:"Kanda",status:"Assigned",date:"Yesterday"},
  {id:3,title:"Refuse collection request",area:"North Ridge",status:"Resolved",date:"12 Nov"}
];
const initialBusinesses = [
  {id:1,name:"Amina Foods & Groceries",category:"Retail",area:"Nima"},
  {id:2,name:"Bright Star Pharmacy",category:"Pharmacy",area:"Kanda"},
  {id:3,name:"Accra Tech Hub",category:"Technology",area:"North Ridge"}
];
const initialBills = [
  {ref:"AYA-2026-10482",holder:"Amina Foods & Groceries",category:"Business operating permit",period:"2026",amount:250,status:"Due",account:"AYA-BIZ-00482"},
  {ref:"AYA-2026-10486",holder:"Amina Foods & Groceries",category:"Property rate",period:"2026",amount:320,status:"Due",account:"AYA-BIZ-00482"},
  {ref:"AYA-2025-10412",holder:"Amina Foods & Groceries",category:"Market toll",period:"2025",amount:180,status:"Paid",account:"AYA-BIZ-00482"},
  {ref:"AYA-2026-10480",holder:"Kofi Mensah · Kanda",category:"Property rate",period:"2026",amount:450,status:"Due",account:"AYA-CIT-01842"},
  {ref:"AYA-2025-0998",holder:"Kofi Mensah · Kanda",category:"Property rate",period:"2025",amount:380,status:"Paid",account:"AYA-CIT-01842"},
  {ref:"AYA-2026-10391",holder:"Nima Market Traders Association",category:"Market toll",period:"Nov 2026",amount:20,status:"Due"},
  {ref:"AYA-2026-10377",holder:"Bright Star Pharmacy",category:"Business operating permit",period:"2026",amount:250,status:"Paid"}
];
const shortRole = {citizen:"CITIZEN",business:"BIZ",officer:"OFFICER",admin:"ADMIN"};
const roleLabels = {citizen:"Citizen",business:"Business owner",officer:"Field Officer",admin:"Admin"};
const NETWORK_MAP = {"MTN MoMo":"MTN","Telecel Cash":"Telecel","AT Money":"AT"};
const defaultAnnouncements = [
  ["Municipal town hall engagement","Residents are invited to participate in community consultation.","14 Nov 2026","Community"],
  ["Sanitation and clean-up exercise","Community clean-up information and participation details.","12 Nov 2026","Sanitation"],
  ["Business registration support","Information for local businesses on permits and registration.","10 Nov 2026","Business"]
];

const sampleAreas = [
  {name:"Nima",lat:5.58330,lng:-0.19600},
  {name:"Kanda",lat:5.57300,lng:-0.20700},
  {name:"North Ridge",lat:5.56800,lng:-0.20100},
  {name:"Maamobi",lat:5.58600,lng:-0.19200},
  {name:"Dzorwulu",lat:5.60700,lng:-0.18800},
  {name:"Accra New Town",lat:5.59100,lng:-0.20200},
  {name:"Pig Farm",lat:5.58200,lng:-0.20700}
];
const nearestArea = (latitude,longitude) => {
  let best = null, bestKm = Infinity;
  sampleAreas.forEach(a => {
    const km = Math.hypot((a.lat-latitude)*111,(a.lng-longitude)*111*Math.cos(latitude*Math.PI/180));
    if (km < bestKm) { bestKm = km; best = a.name; }
  });
  return bestKm <= 5 ? best : null;
};

function Button({children,onPress,secondary=false,small=false}) {
  return <TouchableOpacity onPress={onPress} style={[styles.button, secondary && styles.buttonSecondary, small && styles.buttonSmall]}><Text style={[styles.buttonText,secondary && styles.buttonSecondaryText]}>{children}</Text></TouchableOpacity>;
}
function Card({children,style}) { return <View style={[styles.card,style]}>{children}</View>; }
function Section({title,action,onAction}) { return <View style={styles.sectionHead}><Text style={styles.sectionTitle}>{title}</Text>{action ? <TouchableOpacity onPress={onAction}><Text style={styles.link}>{action}</Text></TouchableOpacity> : null}</View>; }
function Stat({label,value,change}) { return <Card style={{flex:1,minWidth:"46%"}}><Text style={styles.statLabel}>{label}</Text><Text style={styles.statValue}>{value}</Text><Text style={styles.statChange}>{change}</Text></Card>; }

export default function App() {
  const [loading,setLoading] = useState(true);
  const [tab,setTab] = useState("Overview");
  const {width} = useWindowDimensions();
  const narrow = width < 400;
  const [issues,setIssues] = useState(initialIssues);
  const [businesses,setBusinesses] = useState(initialBusinesses);
  const [search,setSearch] = useState("");
  const [showIssue,setShowIssue] = useState(false);
  const [showBusiness,setShowBusiness] = useState(false);
  const [issueTitle,setIssueTitle] = useState("");
  const [issueArea,setIssueArea] = useState("");
  const [businessName,setBusinessName] = useState("");
  const [businessCategory,setBusinessCategory] = useState("");
  const [businessArea,setBusinessArea] = useState("");
  const [receipt,setReceipt] = useState(false);
  const [bills,setBills] = useState(initialBills);
  const [payOpen,setPayOpen] = useState(false);
  const [payStep,setPayStep] = useState("lookup");
  const [billRef,setBillRef] = useState("");
  const [bill,setBill] = useState(null);
  const [network,setNetwork] = useState("MTN MoMo");
  const [phone,setPhone] = useState("");
  const [paying,setPaying] = useState(false);
  const [payError,setPayError] = useState("");
  const [payment,setPayment] = useState(null);
  const [paidTxns,setPaidTxns] = useState([]);
  const payTimer = useRef(null);
  const [issueDescription,setIssueDescription] = useState("");
  const [issuePhoto,setIssuePhoto] = useState(null);
  const [issueCoords,setIssueCoords] = useState(null);
  const [issueError,setIssueError] = useState("");
  const [locating,setLocating] = useState(false);
  const [gpsFailed,setGpsFailed] = useState(false);
  const [gpsAccuracy,setGpsAccuracy] = useState(null);
  const [tracking,setTracking] = useState(false);
  const watchRef = useRef(null);
  const [notifications,setNotifications] = useState([]);
  const [assignOpen,setAssignOpen] = useState(false);
  const [assignOfficer,setAssignOfficer] = useState(null);
  const [selectedTasks,setSelectedTasks] = useState([]);
  const [assignError,setAssignError] = useState("");
  const [user,setUser] = useState(null);
  const [payerAccount,setPayerAccount] = useState(null);
  const [signInOpen,setSignInOpen] = useState(false);
  const [loginEmail,setLoginEmail] = useState("");
  const [loginPassword,setLoginPassword] = useState("");
  const [loginName,setLoginName] = useState("");
  const [loginMode,setLoginMode] = useState("login");
  const [loginBusy,setLoginBusy] = useState(false);
  const [loginError,setLoginError] = useState("");
  const [loginNotice,setLoginNotice] = useState("");
  const [acctView,setAcctView] = useState("info");
  const [upName,setUpName] = useState("");
  const [upPhone,setUpPhone] = useState("");
  const [upArea,setUpArea] = useState("");
  const [upError,setUpError] = useState("");
  const [pwCur,setPwCur] = useState("");
  const [pwNew,setPwNew] = useState("");
  const [pwConfirm,setPwConfirm] = useState("");
  const [pwMsg,setPwMsg] = useState("");
  const [usersList,setUsersList] = useState(null);
  const [nuEmail,setNuEmail] = useState("");
  const [nuName,setNuName] = useState("");
  const [nuRole,setNuRole] = useState("CITIZEN");
  const [nuPhone,setNuPhone] = useState("");
  const [nuArea,setNuArea] = useState("");
  const [nuPass,setNuPass] = useState("");
  const [nuError,setNuError] = useState("");
  const [announcements,setAnnouncements] = useState([]);
  const [transactions,setTransactions] = useState([]);
  const [restrictedNotice,setRestrictedNotice] = useState(false);
  const [accountOpen,setAccountOpen] = useState(false);
  const [editingProfile,setEditingProfile] = useState(false);
  const [profilePhone,setProfilePhone] = useState("");
  const [profileEmail,setProfileEmail] = useState("");
  const [profileArea,setProfileArea] = useState("");
  const [profileError,setProfileError] = useState("");
  const [payFromAccount,setPayFromAccount] = useState(false);
  const [poll,setPoll] = useState(null);
  const [feedbackList,setFeedbackList] = useState([{id:1,title:"More recycling points",message:"Add recycling bins near the market.",status:"Under review",date:"10 Nov"}]);
  const [fbTitle,setFbTitle] = useState("");
  const [fbMessage,setFbMessage] = useState("");
  const [fbError,setFbError] = useState("");
  const [schedule,setSchedule] = useState([
    {day:"Monday",areas:"Nima and Maamobi",type:"Household waste",status:"Scheduled"},
    {day:"Tuesday",areas:"Kanda and Ridge",type:"Commercial waste",status:"Scheduled"},
    {day:"Wednesday",areas:"Pig Farm and Accra New Town",type:"Household waste",status:"Scheduled"},
    {day:"Thursday",areas:"Dzorwulu and surrounding areas",type:"Public-area cleaning",status:"Scheduled"},
    {day:"Friday",areas:"Nima and Kanda",type:"Market sanitation",status:"Scheduled"}
  ]);
  const [pickupArea,setPickupArea] = useState("");
  const [pickupType,setPickupType] = useState("Household waste");
  const [pickupRequests,setPickupRequests] = useState([]);
  const [pickupError,setPickupError] = useState("");
  const [bizFilter,setBizFilter] = useState("All");
  const [openOpp,setOpenOpp] = useState(null);
  const [officers,setOfficers] = useState([]);

  useEffect(() => {
    const onBack = () => {
      if (receipt) { setReceipt(false); return true; }
      if (payOpen) {
        if (payTimer.current) clearTimeout(payTimer.current);
        payTimer.current = null; setPaying(false); setPayOpen(false);
        if (payFromAccount) { setPayFromAccount(false); setPayStep("lookup"); setBill(null); setPayment(null); setAccountOpen(true); }
        return true;
      }
      if (showIssue) { setShowIssue(false); return true; }
      if (showBusiness) { setShowBusiness(false); return true; }
      if (assignOpen) { setAssignOpen(false); return true; }
      if (signInOpen) { setSignInOpen(false); return true; }
      if (accountOpen) { setAccountOpen(false); setEditingProfile(false); setProfileError(""); return true; }
      if (tab !== "Overview") { setTab("Overview"); return true; }
      return false;
    };
    const sub = BackHandler.addEventListener("hardwareBackPress", onBack);
    return () => sub.remove();
  }, [tab, receipt, payOpen, showIssue, showBusiness, assignOpen, signInOpen, accountOpen, payFromAccount]);

  useEffect(() => { if (!showIssue) stopTracking(); }, [showIssue]);
  useEffect(() => () => stopTracking(), []);

  const loadAll = async () => {
    const [iss,biz,bl,accs,offs,notifs,anns,pollData,fb,sched,pick,txns] = await Promise.all([
      settle(api("/issues"), null), settle(api("/businesses"), null), settle(api("/bills"), null),
      settle(api("/accounts"), []), settle(api("/officers"), null), settle(api("/notifications"), []),
      settle(api("/announcements"), []), settle(api("/polls/active"), null), settle(api("/feedback"), []),
      settle(api("/sanitation/schedule"), null), settle(api("/pickup-requests"), []), settle(api("/revenue/transactions"), [])
    ]);
    setIssues(iss ? iss.map(mapIssue) : initialIssues);
    setBusinesses(biz ? biz.map(b => ({ id: b.id, name: b.name, category: b.category || "", area: b.area, status: b.status })) : initialBusinesses);
    setBills(bl ? bl.map(mapBill) : initialBills);
    const mine = Array.isArray(accs) && accs.length ? accs[0] : null;
    setPayerAccount(mine ? mapAccount(mine) : null);
    setOfficers(offs ? offs.map(mapOfficer) : []);
    setNotifications(Array.isArray(notifs) ? notifs.map(n => mapNotif(n, user?.fullName)) : []);
    setAnnouncements(Array.isArray(anns) ? anns.map(a => [a.title, a.body, a.eventDate || "", a.category]) : []);
    setPoll(mapPoll(pollData));
    setFeedbackList(Array.isArray(fb) ? fb.map(f => ({ id: f.id, title: f.title, message: f.message, status: f.status, date: fmtDate(f.createdAt) })) : []);
    setSchedule(sched ? sched.map(s => ({ id: s.id, day: s.day, areas: s.areas, type: s.wasteType, status: s.status })) : []);
    setPickupRequests(Array.isArray(pick) ? pick.map(r => ({ id: r.id, area: r.area, type: r.wasteType, status: r.status, date: fmtDate(r.createdAt) })) : []);
    setTransactions(Array.isArray(txns) ? txns : []);
  };
  useEffect(() => { if (user) loadAll(); }, [user]);

  const filteredBusinesses = useMemo(() => businesses.filter(b => (bizFilter === "All" || b.category === bizFilter) && (b.name+" "+b.category+" "+b.area).toLowerCase().includes(search.toLowerCase())),[businesses,search,bizFilter]);
  const bizCategories = useMemo(() => ["All",...Array.from(new Set(businesses.map(b => b.category).filter(Boolean)))],[businesses]);
  const opportunities = [
    {title:"SME business support information",desc:"Grant schemes, training programmes and advisory services for small and medium enterprises in Ayawaso.",deadline:"Rolling intake",contact:"Assembly Business Unit"},
    {title:"Local jobs and skills opportunities",desc:"Vacancies and apprenticeship postings from Assembly departments and partner organisations.",deadline:"Updated weekly",contact:"Employment Desk"},
    {title:"Investment and procurement announcements",desc:"Tenders, partnerships and investment opportunities open to local businesses.",deadline:"See notices",contact:"Procurement Office"}
  ];
  const cycleSchedule = async (i) => {
    const s = schedule[i]; const next = s.status === "Scheduled" ? "Completed" : "Scheduled";
    if (s.id && SCHED_EDIT_ROLES.includes(user?.role)) {
      try { await api(`/sanitation/schedule/${s.id}`, { method: "PATCH", body: { status: next } }); } catch (e) { Alert.alert("Could not update schedule", e.message); return; }
    }
    setSchedule(prev => prev.map((x,j) => j===i ? {...x,status:next} : x));
  };
  const addPickup = async () => {
    if (!pickupArea.trim()) return setPickupError("Enter the area for the pickup.");
    try {
      const row = await api("/pickup-requests", { method: "POST", body: { area: pickupArea.trim(), wasteType: pickupType } });
      setPickupRequests(prev => [{ id: row.id, area: row.area, type: row.wasteType, status: row.status, date: fmtDate(row.createdAt) }, ...prev]);
    } catch (e) { setPickupError(e.message || "Could not submit the request."); return; }
    setPickupArea(""); setPickupError("");
  };
  const detectedArea = issueCoords ? nearestArea(issueCoords.latitude,issueCoords.longitude) : null;
  const role = deriveRole(user, payerAccount?.raw?.type);
  const roleInfo = { label: roleLabels[role], person: user?.fullName || "—", detail: `${user?.role || ""}${user?.area ? " · " + user.area : ""}`, blurb: "" };
  const account = (role === "citizen" || role === "business") ? payerAccount : null;
  const accountBills = account ? bills.filter(b => b.account === account.id) : [];
  const accountDue = accountBills.filter(b => b.status !== "Paid");
  const accountOutstanding = accountDue.reduce((s,b) => s + b.amount,0);
  const paidAccountBills = account ? accountBills.filter(b => b.status === "Paid") : [];
  const accountHistory = account ? [...paidAccountBills.map(b => ({ ref: "RCPT-" + b.ref, billRef: b.ref, category: b.category, amount: b.amount, network: "—", phone: "—", date: b.paidAt ? fmtDate(b.paidAt) : "—", account: b.account })), ...paidTxns.filter(p => p.account === account.id)] : [];
  const accountPaidTotal = accountHistory.reduce((s,p) => s + p.amount,0);
  const accountInitials = account ? account.name.split(" ").map(z => z[0]).join("").slice(0,2) : "";
  const myOfficerName = user?.fullName || "Field Officer";
  const myOfficerTasks = issues.filter(i => i.assignee === myOfficerName).length;
  const myNotifications = notifications;
  const myUnread = myNotifications.filter(n => !n.read).length;
  const adminOnlyTab = (role === "citizen" || role === "business") && tab === "Field Officers";
  const roleHome = role === "business" ? "Revenue360" : "Overview";
  const activeTab = adminOnlyTab ? roleHome : tab;
  useEffect(() => {
    if (!adminOnlyTab) return;
    setTab(roleHome);
    setRestrictedNotice(true);
  }, [adminOnlyTab, roleHome]);

  const nav = ["Overview","Revenue360","AyawasoFix","AyawasoClean","AyawasoBiz","AyawasoConnect","Field Officers"];
  const changeStatus = async (id) => {
    const item = issues.find(i => String(i.id) === String(id));
    if (!item) return;
    const order = ["Open","Assigned","Resolved"];
    const next = order[(order.indexOf(item.status)+1)%order.length];
    if (ISSUE_EDIT_ROLES.includes(user?.role)) {
      try {
        await api(`/issues/${item.id}/status`, { method: "PATCH", body: { status: DEMO_STATUS[next] } });
        const fresh = await api("/issues");
        setIssues(fresh.map(mapIssue));
      } catch (e) { Alert.alert("Could not update report", e.message); }
      return;
    }
    setIssues(prev => prev.map(x => x.id===id ? {...x,status:next} : x));
  };
  const addIssue = async () => {
    if (!issueTitle.trim()) return setIssueError("Enter a short title for the problem.");
    if (!issueDescription.trim()) return setIssueError("Describe the problem so the Assembly can act on it.");
    if (!issueArea.trim()) return setIssueError("Enter or capture the electoral area.");
    if (!issueCoords) return setIssueError("Capture the GPS location of the problem.");
    if (!issuePhoto) return setIssueError("Add a picture of the problem.");
    try {
      const row = await api("/issues", { method: "POST", body: { title: issueTitle.trim(), description: issueDescription.trim(), area: issueArea.trim(), latitude: issueCoords.latitude, longitude: issueCoords.longitude, photoUrl: null } });
      const mapped = mapIssue(row); mapped.photo = issuePhoto; mapped.coords = issueCoords;
      setIssues(prev => [mapped, ...prev]);
    } catch (e) { setIssueError(e.message || "Could not submit the report."); return; }
    setIssueTitle(""); setIssueDescription(""); setIssueArea(""); setIssuePhoto(null); setIssueCoords(null); setIssueError(""); setGpsFailed(false); setGpsAccuracy(null); setShowIssue(false);
  };
  const openIssue = () => { setIssueError(""); setGpsFailed(false); setGpsAccuracy(null); setShowIssue(true); };
  const usePhoto = (result) => {
    if (result.canceled) return;
    const asset = result.assets && result.assets[0];
    if (asset) { setIssuePhoto(asset.uri); setIssueError(""); }
  };
  const takePhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return setIssueError("Camera permission is needed to photograph the problem.");
      usePhoto(await ImagePicker.launchCameraAsync({quality:0.6,allowsEditing:true,aspect:[4,3]}));
    } catch { setIssueError("Camera is not available here. Choose a photo from the gallery instead."); }
  };
  const pickPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return setIssueError("Photo library permission is needed to attach a picture.");
      usePhoto(await ImagePicker.launchImageLibraryAsync({quality:0.6,allowsEditing:true,aspect:[4,3],mediaTypes:["images"]}));
    } catch { setIssueError("Could not open the photo library on this device."); }
  };
  const useGps = async () => {
    setLocating(true); setIssueError(""); setGpsFailed(false);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") return setIssueError("Location permission is needed to capture the GPS of the electoral area.");
      const pos = await Promise.race([
        Location.getCurrentPositionAsync({accuracy:Location.Accuracy.Balanced}),
        new Promise((_,reject) => setTimeout(() => reject(new Error("gps-timeout")),15000))
      ]);
      const coords = {latitude:pos.coords.latitude,longitude:pos.coords.longitude};
      setIssueCoords(coords);
      setGpsAccuracy(pos.coords.accuracy != null ? Math.round(pos.coords.accuracy) : null);
      const area = nearestArea(coords.latitude,coords.longitude);
      if (area) setIssueArea(area);
    } catch {
      setGpsFailed(true);
      setGpsAccuracy(null);
      setIssueError("Could not read GPS. Move to an open area and try again, or use the sample location for the demo.");
    }
    finally { setLocating(false); }
  };
  const useSampleGps = () => {
    const coords = {latitude:5.58330,longitude:-0.19600,sample:true};
    setIssueCoords(coords); setIssueArea("Nima"); setGpsFailed(false); setIssueError("");
  };
  const stopTracking = () => {
    if (watchRef.current) { watchRef.current.remove(); watchRef.current = null; }
    setTracking(false);
  };
  const startTracking = async () => {
    setIssueError(""); setGpsFailed(false);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") { setGpsFailed(true); return setIssueError("Location permission is needed for live tracking."); }
      if (watchRef.current) watchRef.current.remove();
      watchRef.current = await Location.watchPositionAsync(
        {accuracy:Location.Accuracy.Balanced, timeInterval:2000, distanceInterval:5},
        pos => {
          const coords = {latitude:pos.coords.latitude,longitude:pos.coords.longitude};
          setIssueCoords(coords);
          setGpsAccuracy(pos.coords.accuracy != null ? Math.round(pos.coords.accuracy) : null);
          const area = nearestArea(coords.latitude,coords.longitude);
          if (area) setIssueArea(area);
        }
      );
      setTracking(true);
    } catch { setGpsFailed(true); setIssueError("Live tracking is not available on this device."); }
  };
  const openAccount = () => { if (!account) return; setEditingProfile(false); setProfileError(""); setAccountOpen(true); };
  const closeAccount = () => { setAccountOpen(false); setEditingProfile(false); setProfileError(""); };
  const openSignIn = () => { setAcctView("info"); setSignInOpen(true); };
  const signOut = () => { authToken = null; setUser(null); setSignInOpen(false); setAcctView("info"); };
  const openProfileEdit = () => { setUpName(user?.fullName || ""); setUpPhone(""); setUpArea(""); setUpError(""); setAcctView("profile"); };
  const saveUserProfile = async () => {
    if (!upName.trim()) return setUpError("Enter your full name.");
    const body = { fullName: upName.trim() };
    if (upPhone.trim()) body.phone = upPhone.trim();
    if (upArea.trim()) body.area = upArea.trim();
    try {
      const row = await api("/users/me", { method: "PATCH", body });
      setUser(prev => ({ ...prev, ...row }));
      setAcctView("info"); setUpError("");
    } catch (e) { setUpError(e.message || "Could not save profile."); }
  };
  const changePassword = async () => {
    setPwMsg("");
    if (!pwCur) return setPwMsg("Enter your current password.");
    if (pwNew.length < 12) return setPwMsg("New password must be at least 12 characters.");
    if (pwNew !== pwConfirm) return setPwMsg("Passwords do not match.");
    try {
      await api("/auth/change-password", { method: "POST", body: { currentPassword: pwCur, newPassword: pwNew } });
      setPwCur(""); setPwNew(""); setPwConfirm(""); setPwMsg("Password updated.");
    } catch (e) { setPwMsg(e.message || "Could not change password."); }
  };
  const openUsers = async () => {
    setAcctView("users"); setNuError("");
    try { setUsersList(await api("/users")); } catch (e) { setNuError(e.message); }
  };
  const createUser = async () => {
    setNuError("");
    if (!nuEmail.trim() || !nuName.trim() || !nuPass) return setNuError("Email, name and password are required.");
    if (nuPass.length < 12) return setNuError("Password must be at least 12 characters.");
    try {
      await api("/users", { method: "POST", body: { email: nuEmail.trim().toLowerCase(), fullName: nuName.trim(), password: nuPass, role: nuRole, phone: nuPhone.trim() || undefined, area: nuArea.trim() || undefined } });
      setNuEmail(""); setNuName(""); setNuPhone(""); setNuArea(""); setNuPass("");
      setUsersList(await api("/users"));
    } catch (e) { setNuError(e.message || "Could not create user."); }
  };
  const doLogin = async () => {
    if (!/^\S+@\S+\.\S+$/.test(loginEmail.trim())) return setLoginError("Enter a valid email address.");
    if (!loginPassword) return setLoginError("Enter your password.");
    setLoginBusy(true); setLoginError("");
    try {
      const r = await api("/auth/login", { method: "POST", body: { email: loginEmail.trim().toLowerCase(), password: loginPassword } });
      authToken = r.accessToken; setUser(r.user); setLoginPassword(""); setSignInOpen(false);
    } catch (e) { setLoginError(e.message || "Sign in failed."); }
    finally { setLoginBusy(false); }
  };
  const doRegister = async () => {
    if (!loginName.trim()) return setLoginError("Enter your full name.");
    if (!/^\S+@\S+\.\S+$/.test(loginEmail.trim())) return setLoginError("Enter a valid email address.");
    if (loginPassword.length < 12) return setLoginError("Password must be at least 12 characters.");
    setLoginBusy(true); setLoginError("");
    try {
      await api("/auth/register", { method: "POST", body: { email: loginEmail.trim().toLowerCase(), fullName: loginName.trim(), password: loginPassword } });
      setLoginMode("login"); setLoginPassword(""); setLoginError("");
      setLoginNotice("Account created — an Assembly admin must approve it before you can sign in.");
    } catch (e) { setLoginError(e.message || "Registration failed."); }
    finally { setLoginBusy(false); }
  };
  const activateUser = async (u) => {
    try {
      await api(`/users/${u.id}`, { method: "PATCH", body: { active: true } });
      setUsersList(await api("/users"));
    } catch (e) { setNuError(e.message || "Could not activate account."); }
  };
  const startEditProfile = () => {
    setProfilePhone((account.phone || "").replace(/\D/g,"")); setProfileEmail(account.email === "—" ? "" : account.email); setProfileArea(account.area === "—" ? "" : account.area);
    setProfileError(""); setEditingProfile(true);
  };
  const saveProfile = async () => {
    if (!/^0\d{9}$/.test(profilePhone)) return setProfileError("Enter a valid 10-digit contact phone starting with 0.");
    if (!/^\S+@\S+\.\S+$/.test(profileEmail.trim())) return setProfileError("Enter a valid email address for the account.");
    if (!profileArea.trim()) return setProfileError("Enter the electoral area for this account.");
    try {
      const row = await api(`/accounts/${payerAccount.accountDbId}`, { method: "PATCH", body: { phone: profilePhone, email: profileEmail.trim(), area: profileArea.trim() } });
      setPayerAccount(mapAccount({ ...payerAccount.raw, ...row }));
      setEditingProfile(false); setProfileError("");
    } catch (e) { setProfileError(e.message || "Could not save profile."); }
  };
  const openAssign = () => {
    setAssignOfficer(null); setSelectedTasks([]); setAssignError(""); setAssignOpen(true);
  };
  const toggleTask = (id) => setSelectedTasks(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev,id]);
  const assignTasks = async () => {
    if (!assignOfficer) return setAssignError("Select the field officer receiving the tasks.");
    if (!selectedTasks.length) return setAssignError("Select at least one task to assign.");
    try {
      for (const id of selectedTasks) await api(`/issues/${id}/assign`, { method: "POST", body: { officerId: assignOfficer } });
      const [freshIssues, freshOfficers, freshNotifs] = await Promise.all([api("/issues"), api("/officers"), api("/notifications")]);
      setIssues(freshIssues.map(mapIssue));
      setOfficers(freshOfficers.map(mapOfficer));
      setNotifications(freshNotifs.map(n => mapNotif(n, user?.fullName)));
      setAssignOpen(false);
    } catch (e) { setAssignError(e.message || "Assignment failed."); }
  };
  const markRead = async (id) => {
    try { await api(`/notifications/${id}/read`, { method: "POST" }); } catch {}
    setNotifications(prev => prev.map(n => n.id === id ? {...n,read:true} : n));
  };
  const markAllRead = async () => {
    try { await api("/notifications/read-all", { method: "POST" }); } catch {}
    setNotifications(prev => prev.map(n => ({...n,read:true})));
  };
  const addBusiness = async () => {
    if (!businessName.trim() || !businessCategory.trim() || !businessArea.trim()) return Alert.alert("Missing details","Complete all business fields.");
    try {
      const row = await api("/businesses", { method: "POST", body: { businessNo: "BIZ-" + Date.now().toString(36).toUpperCase(), name: businessName.trim(), category: businessCategory.trim(), area: businessArea.trim() } });
      setBusinesses(prev => [{id:row.id,name:row.name,category:row.category||"",area:row.area},...prev]);
      setBusinessName(""); setBusinessCategory(""); setBusinessArea(""); setShowBusiness(false);
    } catch (e) { Alert.alert("Could not add business", e.message); }
  };
  const maskPhone = (p) => p.slice(0,3) + "••••" + p.slice(-3);
  const openPay = () => {
    setPayStep("lookup"); setBillRef(""); setBill(null); setNetwork("MTN MoMo"); setPhone("");
    setPayError(""); setPayment(null); setPaying(false); setPayFromAccount(false); setPayOpen(true);
  };
  const payAccountBill = (b) => {
    setAccountOpen(false); setEditingProfile(false); setProfileError("");
    setPayFromAccount(true); setBill(b); setBillRef(b.ref); setNetwork("MTN MoMo"); setPhone("");
    setPayError(""); setPayment(null); setPaying(false); setPayStep("pay"); setPayOpen(true);
  };
  const closePay = () => {
    if (payTimer.current) clearTimeout(payTimer.current);
    payTimer.current = null; setPaying(false); setPayOpen(false);
    if (payFromAccount) { setPayFromAccount(false); setPayStep("lookup"); setBill(null); setPayment(null); setAccountOpen(true); }
  };
  const findBill = async (ref) => {
    const q = String(ref === undefined ? billRef : ref).trim().toUpperCase();
    if (!q) { setPayError("Enter a bill reference to continue."); return; }
    try {
      const row = await api(`/bills/${encodeURIComponent(q)}`);
      const mapped = mapBill(row);
      if (mapped.status === "Paid") { setPayError(`Bill ${mapped.ref} is already paid.`); return; }
      setBill(mapped); setBillRef(mapped.ref); setPayError(""); setPayStep("pay"); return;
    } catch {}
    const found = bills.find(b => b.ref.toUpperCase() === q);
    if (!found) { setPayError("No bill found for that reference. Tap a sample bill below."); return; }
    if (found.status === "Paid") { setPayError(`Bill ${found.ref} is already paid.`); return; }
    setBill(found); setBillRef(found.ref); setPayError(""); setPayStep("pay");
  };
  const payBill = async () => {
    if (!/^0\d{9}$/.test(phone)) { setPayError("Enter a valid 10-digit mobile money number starting with 0."); return; }
    setPayError(""); setPaying(true);
    try {
      const res = await api(`/bills/${encodeURIComponent(bill.ref)}/pay`, { method: "POST", body: { phone, network: NETWORK_MAP[network] || "MTN" } });
      const r = res.receipt;
      const record = { ref: r.reference, billRef: r.billRef, category: r.category, amount: r.amountPesewas / 100, network, phone: maskPhone(phone), date: "Just now", account: bill.account || null };
      setBills(prev => prev.map(x => x.ref === bill.ref ? {...x,status:"Paid",paidAt:new Date().toISOString()} : x));
      setPaidTxns(prev => [record,...prev]);
      setPayment(record); setPayStep("receipt");
    } catch (e) { setPayError(e.message || "Payment failed. Please try again."); }
    finally { setPaying(false); }
  };

  const Tricolor = ({height=3}) => <View style={{flexDirection:"row",height,overflow:"hidden"}}><View style={{flex:1,backgroundColor:GH.red}}/><View style={{flex:1,backgroundColor:GH.gold}}/><View style={{flex:1,backgroundColor:GH.green}}/></View>;

  const LogoMark = ({ size = 42 }) => {
    const u = size / 44;
    return <View style={{ width:size, height:size, borderRadius:size/2, borderWidth:Math.max(1,2*u), borderColor:C.gold, backgroundColor:C.white, alignItems:"center", justifyContent:"center", overflow:"hidden" }}>
      <Image source={require("./assets/ghana-coat-of-arms.png")} style={{ width:size*0.94, height:size*0.94 }} resizeMode="cover"/>
    </View>;
  };

  const Header = () => <View style={styles.header}>
    <Tricolor height={3}/>
    <View style={styles.headerRow}>
    <TouchableOpacity style={styles.brandRow} onPress={() => setTab("Overview")} accessibilityRole="button" accessibilityLabel="Go back to Overview home"><View style={{marginRight:10}}><LogoMark size={44}/></View><View><Text style={styles.brand}>SMART <Text style={{color:GH.red}}>AYAWASO</Text></Text><Text style={styles.brandSub}>AYAWASO CENTRAL MUNICIPAL ASSEMBLY</Text></View></TouchableOpacity>
    <TouchableOpacity style={styles.headerTag} onPress={openSignIn} accessibilityRole="button" accessibilityLabel={`Account. Signed in as ${roleInfo.label}. Open account`}><Text style={styles.headerTagText} numberOfLines={1}>{narrow ? shortRole[role] : `LIVE · ${shortRole[role]}`}</Text></TouchableOpacity>
    </View>
  </View>;

  const Overview = () => <View>
    <Text style={styles.greeting}>Municipal overview</Text><Text style={styles.subGreeting}>{role==="officer" ? "Your field assignments and notifications." : role==="business" ? "Manage your business bills and payments." : role==="citizen" ? "Your Assembly bills, reports and services." : "One Assembly. One Platform. Better Services."}</Text>
    <Card><View style={styles.officerRow}><View style={styles.avatar}><Text style={styles.avatarText}>{roleInfo.person.split(" ").map(z => z[0]).join("").slice(0,2)}</Text></View><View style={{flex:1}}><Text style={styles.rowTitle}>Signed in as {roleInfo.label}</Text><Text style={styles.rowSub}>{roleInfo.person} · {roleInfo.detail}</Text><Text style={styles.muted}>Signed in · {user?.email}</Text></View><TouchableOpacity onPress={openSignIn} style={{paddingLeft:8}}><Text style={styles.link}>Switch</Text></TouchableOpacity></View></Card>
    {role==="admin" ? <>
      <View style={styles.statGrid}><Stat label="Revenue collected" value="GH₵ 284,650" change="Illustrative demo figure"/><Stat label="Registered businesses" value={String(businesses.length+1240)} change="Demo directory"/><Stat label="Community reports" value={String(issues.length+42)} change="Across electoral areas"/><Stat label="Resolved reports" value={String(issues.filter(i=>i.status==="Resolved").length+31)} change="Illustrative demo figure"/></View>
      <Section title="Revenue performance" action="View Revenue360" onAction={()=>setTab("Revenue360")}/>
      <Card><View style={styles.chartHead}><Text style={styles.cardTitle}>Monthly collections</Text><Text style={styles.muted}>GH₵ thousands</Text></View><View style={styles.chart}>{[38,54,46,68,58,82,73].map((v,i)=><View key={i} style={styles.barCol}><View style={[styles.bar,{height:v}]} /><Text style={styles.barLabel}>{["May","Jun","Jul","Aug","Sep","Oct","Nov"][i]}</Text></View>)}</View></Card>
    </> : <Card><Text style={styles.cardTitle}>Municipal figures are Admin-only</Text><Text style={styles.rowSub}>Municipal revenue, business and report totals are hidden for the {roleInfo.label} role.</Text><Button small secondary onPress={openSignIn}>Switch to Admin to view</Button></Card>}
    <Section title="Recent community reports" action="View all" onAction={()=>setTab("AyawasoFix")}/>
    {issues.slice(0,2).map(i=><IssueRow key={i.id} item={i} onPress={()=>changeStatus(i.id)}/>)}
    <Text style={styles.note}>All figures and records shown are sample demonstration data.</Text>
  </View>;

  const IssueRow = ({item,onPress}) => <TouchableOpacity onPress={onPress} style={[styles.listRow,{alignItems:"flex-start"}]}>
    {item.photo ? <Image source={{uri:item.photo}} style={styles.thumb}/> : null}
    <View style={{flex:1}}><Text style={styles.rowTitle}>{item.title}</Text><Text style={styles.rowSub}>{item.area} · {item.date}{item.coords ? (item.coords.sample ? " · GPS sample" : " · GPS") : ""}</Text>{item.assignee ? <Text style={styles.muted}>Assigned to {item.assignee}</Text> : null}{item.description ? <Text style={styles.rowSub}>{item.description}</Text> : null}{item.coords ? <Text style={styles.muted}>{item.coords.sample ? "Sample GPS" : "GPS"} {item.coords.latitude.toFixed(4)}, {item.coords.longitude.toFixed(4)}</Text> : null}</View>
    <Text style={[styles.status,statusStyle(item.status)]}>{item.status}</Text>
  </TouchableOpacity>;
  const statusStyle = (s) => s==="Resolved" ? {color:C.green,backgroundColor:"#E7F5EE"} : s==="Assigned" ? {color:C.blue,backgroundColor:"#EAF1FB"} : {color:"#A36B16",backgroundColor:"#FFF4DE"};

  const Revenue = () => <View><Text style={styles.greeting}>Revenue360</Text><Text style={styles.subGreeting}>{role==="admin" ? "Revenue mobilisation and account management" : "Your bills, payments and receipts"}</Text>
    {role==="admin" ? <View style={styles.statGrid}><Stat label="Today's collections" value="GH₵ 8,420" change="Sample data"/><Stat label="Pending payments" value="GH₵ 12,800" change="Sample data"/></View> : <Text style={styles.note}>Municipal collection figures are Admin-only.</Text>}
    {account ? <>
      <Section title="My revenue account"/>
      <Card><View style={styles.officerRow}><View style={styles.avatar}><Text style={styles.avatarText}>{accountInitials}</Text></View><View style={{flex:1}}><Text style={styles.rowTitle}>{account.name}</Text><Text style={styles.rowSub}>{account.id} · {account.area}</Text><Text style={styles.muted}>Signed in · demo taxpayer account</Text></View><Text style={[styles.status,accountDue.length?styles.statusWarn:null]}>{accountDue.length ? `${accountDue.length} due` : "Clear"}</Text></View>
        <Text style={styles.rowSub}>{accountDue.length ? `GH₵ ${accountOutstanding} outstanding` : "No outstanding bills"} · GH₵ {accountPaidTotal} paid on account</Text>
        <Button small onPress={openAccount}>Open my dashboard</Button></Card>
    </> : <>
      <Section title={role==="officer" ? "My field account" : "Administrator session"}/>
      <Card><View style={styles.officerRow}><View style={styles.avatar}><Text style={styles.avatarText}>{roleInfo.person.split(" ").map(z => z[0]).join("").slice(0,2)}</Text></View><View style={{flex:1}}><Text style={styles.rowTitle}>{roleInfo.person}</Text><Text style={styles.rowSub}>{roleInfo.detail}</Text><Text style={styles.muted}>Signed in · {role==="officer" ? "field officer" : "municipal administrator"} (demo)</Text></View><Text style={[styles.status,role==="officer" ? (myOfficerTasks ? styles.statusWarn : styles.statusIdle) : {color:C.blue,backgroundColor:"#EAF1FB"}]}>{role==="officer" ? `${myOfficerTasks} task${myOfficerTasks===1?"":"s"}` : "Admin"}</Text></View>
        <Text style={styles.rowSub}>{role==="officer" ? `${myUnread} unread notification${myUnread===1?"":"s"} · no bills on this account` : "Full oversight of revenue mobilisation and field operations."}</Text>
        <Button small onPress={()=>setTab("Field Officers")}>{role==="officer" ? "View my tasks" : "Open field team"}</Button></Card>
    </>}
    <Section title="Pay your revenue"/><Card><Text style={styles.cardTitle}>Settle an Assembly bill</Text><Text style={styles.rowSub}>Look up a bill by reference, pay with mobile money and receive a demo receipt.</Text><Button small onPress={openPay}>Pay revenue</Button></Card>
    {role==="admin" && <><Section title="Revenue categories"/>{[["Business operating permits","GH₵ 96,400"],["Property rates","GH₵ 78,250"],["Market tolls","GH₵ 42,000"],["Building permits","GH₵ 31,500"],["Advertising permits","GH₵ 18,700"],["Parking and lorry park fees","GH₵ 17,800"]].map(([a,b])=><View style={styles.listRow} key={a}><Text style={styles.rowTitle}>{a}</Text><Text style={styles.amount}>{b}</Text></View>)}</>}
    <Section title="Recent transactions"/>{account ? (accountHistory.length ? accountHistory.map(h=><View style={styles.listRow} key={h.ref}><Text style={styles.rowSub}>{h.ref} · {h.category} · GH₵ {h.amount}</Text><Text style={styles.status}>Paid</Text></View>) : <Text style={styles.note}>No payments on this account yet.</Text>) : role==="admin" ? transactions.length ? transactions.slice(0,8).map(t=><View style={styles.listRow} key={t.id}><Text style={styles.rowSub}>{t.reference} · {t.revenueCategory} · GH₵ {(t.amountPesewas/100)}</Text><Text style={styles.status}>{t.status}</Text></View>) : <Text style={styles.note}>No recorded transactions yet.</Text> : <Text style={styles.note}>Municipal transaction records are Admin-only.</Text>}
    <Button onPress={()=>setReceipt(true)}>Preview simulated receipt</Button><Text style={styles.note}>No real payments are processed. Figures and receipts are simulated.</Text>
  </View>;

  const Fix = () => <View><Text style={styles.greeting}>AyawasoFix</Text><Text style={styles.subGreeting}>Report community issues and follow their progress.</Text>
    <Button onPress={openIssue}>+ Report an issue</Button><Section title="Community reports"/>{issues.map(i=><IssueRow key={i.id} item={i} onPress={()=>changeStatus(i.id)}/>)}
    <Text style={styles.note}>Reports are saved to the Assembly API. Assembly staff can tap a report to update its status.</Text>
  </View>;

  const Clean = () => <View><Text style={styles.greeting}>AyawasoClean</Text><Text style={styles.subGreeting}>Sanitation schedules and environmental services</Text>
    <View style={styles.statGrid}><Stat label="Scheduled collections" value={String(schedule.filter(s=>s.status==="Scheduled").length)} change="This week · demo"/><Stat label="Completed routes" value={String(schedule.filter(s=>s.status==="Completed").length)} change="Tap a route to update"/></View>
    <Section title="Collection schedule" action="Report missed collection" onAction={openIssue}/>{schedule.map((s,i)=><TouchableOpacity key={s.day} onPress={()=>cycleSchedule(i)}><Card><View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center"}}><View style={{flex:1}}><Text style={styles.rowTitle}>{s.day} · {s.areas}</Text><Text style={styles.rowSub}>{s.type}</Text></View><Text style={[styles.status,s.status==="Completed"?{color:C.green,backgroundColor:"#E7F5EE"}:{color:C.blue,backgroundColor:"#EAF1FB"}]}>{s.status}</Text></View></Card></TouchableOpacity>)}
    <Section title="Request bulk pickup"/><Card><TextInput style={styles.input} value={pickupArea} onChangeText={(t)=>{setPickupArea(t);setPickupError("");}} placeholder="Area / location"/><Text style={[styles.statLabel,{marginBottom:6}]}>Waste type</Text><View style={styles.chips}>{["Household waste","Commercial waste","Bulky items","Green waste"].map(t=><TouchableOpacity key={t} onPress={()=>setPickupType(t)} style={[styles.chip,pickupType===t&&styles.chipActive]}><Text style={[styles.chipText,pickupType===t&&styles.chipTextActive]}>{t}</Text></TouchableOpacity>)}</View><Button small onPress={addPickup}>Request pickup</Button>{pickupError ? <Text style={styles.error}>{pickupError}</Text> : null}</Card>
    {pickupRequests.length ? <><Section title="Pickup requests"/>{pickupRequests.map(r=><Card key={r.id}><Text style={styles.rowTitle}>{r.area} · {r.type}</Text><Text style={styles.rowSub}>{r.date} · Demo request</Text><Text style={[styles.status,{color:C.blue,backgroundColor:"#EAF1FB",alignSelf:"flex-start",marginTop:6}]}>{r.status}</Text></Card>)}</> : null}
    <Section title="Recycling & drop-off"/>{[["Ayawaso Material Recovery Centre","Plastics, paper, metals","Mon–Sat · 8:00 AM – 5:00 PM"],["Nima Community Depot","Organic waste, e-waste","Daily · 7:00 AM – 6:00 PM"],["Kanda Sorting Point","Mixed recyclables","Mon/Wed/Fri · 9:00 AM – 3:00 PM"]].map(x=><Card key={x[0]}><Text style={styles.rowTitle}>{x[0]}</Text><Text style={styles.rowSub}>{x[1]}</Text><Text style={styles.muted}>{x[2]}</Text></Card>)}
    <Text style={styles.note}>Collection status changes are demo data and reset when the app restarts.</Text>
  </View>;

  const Biz = () => <View><Text style={styles.greeting}>AyawasoBiz</Text><Text style={styles.subGreeting}>Discover local businesses, opportunities and services.</Text>
    <TextInput value={search} onChangeText={setSearch} placeholder="Search businesses, categories or areas" style={styles.search}/>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:10}}><View style={styles.chips}>{bizCategories.map(c=><TouchableOpacity key={c} onPress={()=>setBizFilter(c)} style={[styles.chip,bizFilter===c&&styles.chipActive]}><Text style={[styles.chipText,bizFilter===c&&styles.chipTextActive]}>{c}</Text></TouchableOpacity>)}</View></ScrollView>
    <Button onPress={()=>setShowBusiness(true)}>+ Add demo business</Button><Section title={`Business directory (${filteredBusinesses.length})`}/>{filteredBusinesses.map(b=><Card key={b.id}><Text style={styles.rowTitle}>{b.name}</Text><Text style={styles.rowSub}>{b.category} · {b.area}</Text><Text style={[styles.status,{color:C.green,backgroundColor:"#E7F5EE",alignSelf:"flex-start",marginTop:6}]}>Listed</Text></Card>)}
    {!filteredBusinesses.length ? <Card><Text style={styles.rowSub}>No businesses match your search or filter.</Text></Card> : null}
    <Section title="Local opportunities" action="Renew demo permit" onAction={()=>setReceipt(true)}/>{opportunities.map((o,i)=><TouchableOpacity key={o.title} onPress={()=>setOpenOpp(i)}><View style={styles.listRow}><Text style={styles.rowTitle}>{o.title}</Text><Text style={styles.link}>Details</Text></View></TouchableOpacity>)}
    <Card><Text style={styles.cardTitle}>Business operating permit</Text><Text style={styles.rowSub}>Renew your demo permit to keep your listing active. Simulated payment only.</Text><Button small onPress={()=>setReceipt(true)}>Renew permit</Button></Card>
    <Text style={styles.note}>Directory and opportunities are demo data — no real businesses or payments.</Text>
  </View>;

  const votePoll = async (index) => {
    if (poll.voted !== null || !poll?.id) return;
    try {
      await api(`/polls/${poll.id}/vote`, { method: "POST", body: { optionId: poll.options[index].id } });
      setPoll(mapPoll(await api("/polls/active")));
    } catch (e) { Alert.alert("Vote failed", e.message); }
  };
  const pollTotal = poll ? poll.options.reduce((s,o) => s+o.votes,0) : 0;
  const addFeedback = async () => {
    if (!fbTitle.trim()) return setFbError("Give your feedback a short title.");
    if (!fbMessage.trim()) return setFbError("Tell the Assembly what you think.");
    try {
      const row = await api("/feedback", { method: "POST", body: { title: fbTitle.trim(), message: fbMessage.trim() } });
      setFeedbackList(prev => [{ id: row.id, title: row.title, message: row.message, status: row.status, date: "Just now" }, ...prev]);
      setFbTitle(""); setFbMessage(""); setFbError("");
    } catch (e) { setFbError(e.message || "Could not submit feedback."); }
  };

  const Connect = () => <View><Text style={styles.greeting}>AyawasoConnect</Text><Text style={styles.subGreeting}>Stay informed and participate in local development.</Text>
    <Section title="Assembly announcements"/>{(announcements.length ? announcements : defaultAnnouncements).map(x=><Card key={x[0]}><Text style={styles.rowTitle}>{x[0]}</Text><Text style={styles.rowSub}>{x[1]}</Text><View style={{flexDirection:"row",justifyContent:"space-between",marginTop:6}}><Text style={styles.muted}>{x[2]}</Text><Text style={[styles.status,{color:C.blue,backgroundColor:"#EAF1FB"}]}>{x[3]}</Text></View></Card>)}
    {poll && poll.options.length ? <><Section title="Community poll"/><Card><Text style={styles.cardTitle}>{poll.question}</Text><Text style={styles.muted}>{pollTotal} votes · {poll.voted === null ? "Tap an option to vote" : "Thanks for voting"}</Text>{poll.options.map((o,i)=><TouchableOpacity key={o.id} onPress={()=>votePoll(i)} style={styles.listRow}><View style={{flex:1}}><Text style={styles.rowTitle}>{o.label}</Text><Text style={styles.rowSub}>{pollTotal ? Math.round(o.votes/pollTotal*100) : 0}% · {o.votes} votes{o.label===(poll.options[poll.voted]||{}).label && poll.voted===i ? " · You voted" : ""}</Text></View><Text style={[styles.status,poll.voted===i?{color:C.blue,backgroundColor:"#EAF1FB"}:styles.statusIdle]}>{poll.voted===i ? "Voted" : "Vote"}</Text></TouchableOpacity>)}</Card></> : null}
    <Section title="Upcoming events"/>{[["Community clean-up exercise","Nov 15 · 7:00 AM · Nima Park","Sanitation"],["Business permit help desk","Nov 18 · 10:00 AM · Assembly office","Business"],["Youth town hall","Nov 22 · 5:00 PM · Community centre","Community"]].map(x=><Card key={x[0]}><Text style={styles.rowTitle}>{x[0]}</Text><Text style={styles.rowSub}>{x[1]}</Text><Text style={[styles.status,{color:C.green,backgroundColor:"#E7F5EE",alignSelf:"flex-start",marginTop:6}]}>{x[2]}</Text></Card>)}
    <Section title="Send feedback"/><Card><TextInput style={styles.input} value={fbTitle} onChangeText={(t)=>{setFbTitle(t);setFbError("");}} placeholder="Feedback title"/><TextInput style={[styles.input,{height:84,textAlignVertical:"top"}]} value={fbMessage} onChangeText={(t)=>{setFbMessage(t);setFbError("");}} placeholder="Share your suggestion or concern with the Assembly" multiline/><Button small onPress={addFeedback}>Submit feedback</Button>{fbError ? <Text style={styles.error}>{fbError}</Text> : null}</Card>
    {feedbackList.length ? <><Section title="Recent feedback"/>{feedbackList.map(f=><Card key={f.id}><Text style={styles.rowTitle}>{f.title}</Text><Text style={styles.rowSub}>{f.message}</Text><View style={{flexDirection:"row",justifyContent:"space-between",marginTop:6}}><Text style={styles.muted}>{f.date}</Text><Text style={styles.status}>{f.status}</Text></View></Card>)}</> : null}
    <Section title="Citizen participation"/><Card><Text style={styles.cardTitle}>Reporting a problem?</Text><Text style={styles.rowSub}>Use AyawasoFix to submit a local issue with photo and GPS evidence.</Text><Button small onPress={()=>setTab("AyawasoFix")}>Open AyawasoFix</Button></Card>
    <Text style={styles.note}>Announcements, poll votes and feedback are saved to your Assembly account.</Text>
  </View>;

  const Officers = () => {
    const unreadCount = myUnread;
    const canAssign = role === "admin";
    const showNotifications = canAssign || role === "officer";
    return <View><Text style={styles.greeting}>Field Officers</Text><Text style={styles.subGreeting}>{role==="officer" ? `${myOfficerName} · your assigned tasks and notifications.` : "Assign tasks and keep the field team notified."}</Text>
      {canAssign && <Button onPress={openAssign}>Assign tasks</Button>}
      {showNotifications && <>
        <Section title={role==="officer" ? "My notifications" : "Assignment notifications"} action={unreadCount ? "Mark all read" : null} onAction={markAllRead}/>
        {myNotifications.length ? myNotifications.map(n => <TouchableOpacity key={n.id} onPress={()=>markRead(n.id)} style={styles.listRow}><View style={{flex:1}}><Text style={styles.rowTitle}>{n.officer} · {n.title}</Text><Text style={styles.rowSub}>{n.body}</Text><Text style={styles.muted}>{n.time}</Text></View><Text style={[styles.status,n.read?styles.statusRead:{color:"#A36B16",backgroundColor:"#FFF4DE"}]}>{n.read ? "Read" : "New"}</Text></TouchableOpacity>)
          : <Text style={styles.note}>{role==="officer" ? "No notifications for you yet. Assignments from the admin appear here." : "No assignment notifications yet. Assign a task to notify an officer."}</Text>}
      </>}
      <Section title="Field team"/>
      {officers.map(o => {
        const tasks = issues.filter(i => i.assignee === o.name);
        const unread = o.unread || 0;
        return <Card key={o.name}><View style={styles.officerRow}><View style={styles.avatar}><Text style={styles.avatarText}>{o.name.split(" ").map(z=>z[0]).join("")}</Text></View><View style={{flex:1}}><Text style={styles.rowTitle}>{o.name}</Text><Text style={styles.rowSub}>{o.role} · {o.area}</Text><Text style={unread ? styles.officerAlert : styles.muted}>{tasks.length ? `${tasks.length} assignment${tasks.length===1?"":"s"}${unread ? ` · ${unread} new notification${unread===1?"":"s"}` : ""}` : "No assignments yet"}</Text></View><Text style={styles.status}>Active</Text></View></Card>;
      })}
      <Text style={styles.note}>Assignments and notifications are stored in the Assembly API for the signed-in account.</Text>
    </View>;
  };

  useEffect(() => { const t = setTimeout(() => setLoading(false), 4200); return () => clearTimeout(t); }, []);

  const Loader = () => {
    const p = useRef(new Animated.Value(0)).current;
    useEffect(() => {
      Animated.timing(p, { toValue: 1, duration: 3800, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }, []);
    const seg = (a,b) => p.interpolate({ inputRange:[a,b], outputRange:[0,1], extrapolate:"clamp" });
    const pop = (a,b) => ({ opacity: seg(a,b), transform:[{ scale: p.interpolate({ inputRange:[a,b], outputRange:[0.6,1], extrapolate:"clamp" }) }] });
    return <SafeAreaView style={{flex:1,backgroundColor:C.navy,alignItems:"center",justifyContent:"center"}}>
      <Animated.View style={pop(0,0.2)}><LogoMark size={96}/></Animated.View>
      <View style={{flexDirection:"row",gap:10,marginTop:24}}>
        {ADINKRA.map((a,i) => <Animated.View key={a.label} accessibilityLabel={`Adinkra symbol: ${a.label}`} style={[{width:44,height:44,borderRadius:22,borderWidth:1.5,borderColor:C.gold,backgroundColor:C.white,alignItems:"center",justifyContent:"center",overflow:"hidden"}, pop(0.16+i*0.07,0.28+i*0.07)]}>
          <Image source={a.src} style={{width:32,height:32}} resizeMode="contain"/>
        </Animated.View>)}
      </View>
      <Animated.View style={[{width:150,height:5,borderRadius:3,overflow:"hidden",flexDirection:"row",marginTop:20}, pop(0.52,0.68)]}>
        <View style={{flex:1,backgroundColor:GH.red}}/><View style={{flex:1,backgroundColor:GH.gold}}/><View style={{flex:1,backgroundColor:GH.green}}/>
      </Animated.View>
      <Animated.Text style={[{marginTop:24,fontSize:21,fontFamily:"Tahoma",fontWeight:"700",color:C.white,letterSpacing:1}, pop(0.66,0.84)]}>SMART <Text style={{color:C.gold}}>AYAWASO</Text></Animated.Text>
      <Animated.Text style={[{marginTop:6,fontSize:9,fontFamily:"Tahoma",fontWeight:"700",color:"#D5DCE8",letterSpacing:1.6}, pop(0.8,1)]}>AYAWASO CENTRAL MUNICIPAL ASSEMBLY</Animated.Text>
    </SafeAreaView>;
  };

  if (loading) return <Loader/>;

  const content = {"Overview":<Overview/>,"Revenue360":<Revenue/>,"AyawasoFix":<Fix/>,"AyawasoClean":<Clean/>,"AyawasoBiz":<Biz/>,"AyawasoConnect":<Connect/>,"Field Officers":<Officers/>}[activeTab];

  if (!user) return <SafeAreaView style={styles.safe}>><StatusBar barStyle="dark-content" backgroundColor={C.white}/>
    <ScrollView contentContainerStyle={{padding:24,flexGrow:1,justifyContent:"center",alignItems:"center"}} keyboardShouldPersistTaps="handled">
      <View style={{alignItems:"center",width:"100%"}}>
        <LogoMark size={110}/>
        <Text style={[styles.brand,{marginTop:14}]}>SMART <Text style={{color:GH.red}}>AYAWASO</Text></Text>
        <Text style={[styles.brandSub,{marginTop:4}]}>AYAWASO CENTRAL MUNICIPAL ASSEMBLY</Text>
        <View style={{width:120,marginTop:10}}><Tricolor height={4}/></View>
        <View style={{flexDirection:"row",gap:8,marginTop:14}}>
          {ADINKRA.map(a=><View key={a.label} accessibilityLabel={`Adinkra symbol: ${a.label}`} style={{width:30,height:30,borderRadius:15,borderWidth:1,borderColor:C.line,backgroundColor:C.white,alignItems:"center",justifyContent:"center",overflow:"hidden"}}><Image source={a.src} style={{width:22,height:22}} resizeMode="contain"/></View>)}
        </View>
      </View>
      <View style={{width:"100%",marginTop:26}}>
      <Text style={[styles.modalTitle,{marginBottom:14,textAlign:"center"}]}>{loginMode === "login" ? "Sign in" : "Create citizen account"}</Text>
      {loginMode === "register" ? <TextInput style={styles.input} value={loginName} onChangeText={setLoginName} placeholder="Full name" autoCapitalize="words"/> : null}
      <TextInput style={styles.input} value={loginEmail} onChangeText={setLoginEmail} placeholder="Email address" keyboardType="email-address" autoCapitalize="none" autoCorrect={false}/>
      <TextInput style={styles.input} value={loginPassword} onChangeText={setLoginPassword} placeholder="Password" secureTextEntry autoCapitalize="none"/>
      {loginError ? <Text style={styles.error}>{loginError}</Text> : null}
      {loginNotice ? <Text style={{fontSize:11,color:C.green,fontWeight:"700",marginBottom:10,textAlign:"center"}}>{loginNotice}</Text> : null}
      <Button onPress={loginMode === "login" ? doLogin : doRegister}>{loginBusy ? "Please wait…" : loginMode === "login" ? "Sign in" : "Register"}</Button>
      <Button secondary onPress={()=>{setLoginMode(loginMode === "login" ? "register" : "login"); setLoginError(""); setLoginNotice("");}}>{loginMode === "login" ? "New citizen account" : "Back to sign in"}</Button>
      <Text style={styles.note}>Demo accounts — citizen@ / business@ / officer1@ / officer2@ / admin@ayawaso.demo · password: DemoPassw0rd!2026</Text>
      <Text style={styles.note}>API: {API_URL}</Text>
      </View>
    </ScrollView>
  </SafeAreaView>;

  return <SafeAreaView style={styles.safe}><StatusBar barStyle="dark-content" backgroundColor={C.white}/><Header/>
    <View style={styles.navWrap}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.nav}>{nav.map(n=><TouchableOpacity key={n} onPress={()=>setTab(n)} style={[styles.navItem,activeTab===n&&styles.navActive]}><Text style={[styles.navText,activeTab===n&&styles.navTextActive]}>{n}</Text></TouchableOpacity>)}</ScrollView></View>
    {restrictedNotice && <View style={styles.restrictBar}><Text style={styles.restrictText}>Admin-only area. You were redirected because you are signed in as {roleInfo.label}.</Text><TouchableOpacity onPress={()=>setRestrictedNotice(false)}><Text style={styles.restrictDismiss}>Dismiss</Text></TouchableOpacity><TouchableOpacity onPress={openSignIn}><Text style={styles.restrictAction}>Switch role</Text></TouchableOpacity></View>}
    <ScrollView style={styles.body} contentContainerStyle={{padding:16,paddingBottom:30}}>{content}</ScrollView>
    <Modal visible={showIssue} transparent animationType="slide" onRequestClose={() => setShowIssue(false)}><View style={styles.modalShade}><View style={styles.modal}><ScrollView style={{maxHeight:600}} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <Text style={styles.modalTitle}>Report a community issue</Text>
      <Text style={[styles.statLabel,{marginBottom:6}]}>Photo evidence</Text>
      {issuePhoto ? <View style={styles.photoWrap}><Image source={{uri:issuePhoto}} style={styles.photo}/><TouchableOpacity onPress={()=>setIssuePhoto(null)} style={styles.photoRemove}><Text style={styles.photoRemoveText}>Remove</Text></TouchableOpacity></View>
        : <View style={styles.photoPick}><Text style={styles.photoHint}>Attach a picture of the problem</Text><View style={styles.photoRow}><TouchableOpacity onPress={takePhoto} style={styles.photoChip}><Text style={styles.photoChipText}>Camera</Text></TouchableOpacity><TouchableOpacity onPress={pickPhoto} style={styles.photoChip}><Text style={styles.photoChipText}>Gallery</Text></TouchableOpacity></View></View>}
      <Text style={styles.gpsHint}>{issuePhoto ? "Photo attached — required to submit." : "No photo attached yet — a photo is required."}</Text>
      <TextInput style={styles.input} value={issueTitle} onChangeText={(t)=>{setIssueTitle(t);setIssueError("");}} placeholder="Problem title e.g. Overflowing refuse"/>
      <TextInput style={[styles.input,{height:84,textAlignVertical:"top"}]} value={issueDescription} onChangeText={(t)=>{setIssueDescription(t);setIssueError("");}} placeholder="Describe the problem in detail" multiline/>
      <TextInput style={styles.input} value={issueArea} onChangeText={(t)=>{setIssueArea(t);setIssueError("");}} placeholder="Electoral area / location"/>
      <TouchableOpacity onPress={useGps} style={styles.gpsBox}><Text style={styles.gpsText}>{tracking ? "Tracking live" : locating ? "Reading GPS…" : issueCoords ? `${issueCoords.sample ? "Sample GPS" : "GPS"} ${issueCoords.latitude.toFixed(5)}, ${issueCoords.longitude.toFixed(5)}` : "Capture GPS of the electoral area"}{issueCoords && !issueCoords.sample && gpsAccuracy != null ? ` · ±${gpsAccuracy}m` : ""}</Text><Text style={styles.link}>{issueCoords && !tracking ? "Refresh" : "Locate"}</Text></TouchableOpacity>
      <TouchableOpacity onPress={tracking ? stopTracking : startTracking} style={styles.linkRow}><Text style={styles.link}>{tracking ? "■ Stop live tracking" : "● Start live tracking"}</Text></TouchableOpacity>
      <Text style={styles.gpsHint}>GPS status: {tracking ? "Tracking live" : locating ? "Reading…" : issueCoords ? (issueCoords.sample ? "Sample location (demo)" : "Locked") : gpsFailed ? "Unavailable" : "Off"}{issueCoords && !issueCoords.sample && gpsAccuracy != null ? ` · accuracy ±${gpsAccuracy} m` : ""}</Text>
      {!issueCoords && gpsFailed ? <TouchableOpacity onPress={useSampleGps} style={styles.linkRow}><Text style={styles.link}>GPS unavailable · Use sample GPS for the demo</Text></TouchableOpacity> : null}
      {issueCoords ? <Text style={styles.gpsHint}>{issueCoords.sample ? "Sample location for the demo (Nima)." : detectedArea ? `Nearest electoral area: ${detectedArea}. Adjust the area above if needed.` : "Outside the sample electoral areas. Enter the area manually."}</Text> : null}
      {issueError ? <Text style={styles.error}>{issueError}</Text> : null}
      <Button onPress={addIssue}>Submit demo report</Button>
      <Button secondary onPress={()=>setShowIssue(false)}>Cancel</Button>
      <Text style={styles.note}>The report, GPS and photo reference are saved to the Assembly API. The photo file stays on this device for the demo.</Text>
    </ScrollView></View></View></Modal>
    <Modal visible={showBusiness} transparent animationType="slide" onRequestClose={() => setShowBusiness(false)}><View style={styles.modalShade}><View style={styles.modal}><Text style={styles.modalTitle}>Add a demo business</Text><TextInput style={styles.input} value={businessName} onChangeText={setBusinessName} placeholder="Business name"/><TextInput style={styles.input} value={businessCategory} onChangeText={setBusinessCategory} placeholder="Business category"/><TextInput style={styles.input} value={businessArea} onChangeText={setBusinessArea} placeholder="Electoral area / location"/><Button onPress={addBusiness}>Save demo business</Button><Button secondary onPress={()=>setShowBusiness(false)}>Cancel</Button></View></View></Modal>
    <Modal visible={receipt} transparent animationType="fade" onRequestClose={() => setReceipt(false)}><View style={styles.modalShade}><View style={styles.modal}><Text style={styles.modalTitle}>SMART AYAWASO</Text><Text style={styles.receiptFlag}>SIMULATED PAYMENT · NOT VALID</Text><Text style={styles.rowTitle}>Demo payment receipt</Text><Text style={styles.rowSub}>Reference: DEMO-2026-10482</Text><Text style={styles.amount}>GH₵ 250.00</Text><Text style={styles.rowSub}>Business operating permit · Sample record</Text><Button onPress={()=>setReceipt(false)}>Close receipt</Button></View></View></Modal>
    <Modal visible={signInOpen} transparent animationType="slide" onRequestClose={()=>{setSignInOpen(false);setAcctView("info");}}><View style={styles.modalShade}><View style={styles.modal}><ScrollView style={{maxHeight:600}} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={styles.modalHead}><Text style={[styles.modalTitle,{marginBottom:0}]}>Account</Text>{acctView !== "info" ? <TouchableOpacity onPress={()=>setAcctView("info")}><Text style={styles.link}>Back</Text></TouchableOpacity> : null}</View>
      {acctView === "info" && <>
        <View style={styles.officerRow}><View style={styles.avatar}><Text style={styles.avatarText}>{(user?.fullName||"U").split(" ").map(z=>z[0]).join("").slice(0,2)}</Text></View><View style={{flex:1}}><Text style={styles.rowTitle}>{user?.fullName}</Text><Text style={styles.rowSub}>{user?.email}</Text><Text style={styles.muted}>{user?.role}{payerAccount ? ` · ${payerAccount.id}` : ""}</Text></View></View>
        <Text style={styles.rowSub}>Role in this app: {roleInfo.label}. Access is enforced by the Assembly API.</Text>
        <Button small secondary onPress={openProfileEdit}>Edit profile</Button>
        <Button small secondary onPress={()=>{setPwCur("");setPwNew("");setPwConfirm("");setPwMsg("");setAcctView("password");}}>Change password</Button>
        {["SUPER_ADMIN","ASSEMBLY_ADMIN"].includes(user?.role) ? <Button small secondary onPress={openUsers}>Manage user accounts</Button> : null}
        <Button onPress={signOut}>Sign out</Button>
        <Button secondary onPress={()=>setSignInOpen(false)}>Close</Button>
        <Text style={styles.note}>API: {API_URL}</Text>
      </>}
      {acctView === "profile" && <>
        <Text style={styles.rowSub}>Update your name, phone and electoral area.</Text>
        <TextInput style={styles.input} value={upName} onChangeText={setUpName} placeholder="Full name" autoCapitalize="words"/>
        <TextInput style={styles.input} value={upPhone} onChangeText={setUpPhone} placeholder="Phone e.g. 0241234567" keyboardType="phone-pad" maxLength={10}/>
        <TextInput style={styles.input} value={upArea} onChangeText={setUpArea} placeholder="Electoral area"/>
        {upError ? <Text style={styles.error}>{upError}</Text> : null}
        <Button onPress={saveUserProfile}>Save profile</Button>
        <Button secondary onPress={()=>setAcctView("info")}>Cancel</Button>
      </>}
      {acctView === "password" && <>
        <Text style={styles.rowSub}>Choose a new password (min 12 characters).</Text>
        <TextInput style={styles.input} value={pwCur} onChangeText={setPwCur} placeholder="Current password" secureTextEntry autoCapitalize="none"/>
        <TextInput style={styles.input} value={pwNew} onChangeText={setPwNew} placeholder="New password" secureTextEntry autoCapitalize="none"/>
        <TextInput style={styles.input} value={pwConfirm} onChangeText={setPwConfirm} placeholder="Confirm new password" secureTextEntry autoCapitalize="none"/>
        {pwMsg ? <Text style={pwMsg==="Password updated."?styles.gpsHint:styles.error}>{pwMsg}</Text> : null}
        <Button onPress={changePassword}>Update password</Button>
        <Button secondary onPress={()=>setAcctView("info")}>Cancel</Button>
      </>}
      {acctView === "users" && <>
        <Text style={styles.rowSub}>All registered accounts. Create staff or citizen logins here.</Text>
        <Text style={[styles.statLabel,{marginTop:8,marginBottom:6}]}>New account</Text>
        <TextInput style={styles.input} value={nuEmail} onChangeText={setNuEmail} placeholder="Email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false}/>
        <TextInput style={styles.input} value={nuName} onChangeText={setNuName} placeholder="Full name" autoCapitalize="words"/>
        <View style={styles.chips}>{["CITIZEN","ASSEMBLY_MEMBER","FIELD_OFFICER","SANITATION_OFFICER","FINANCE","REVENUE_OFFICER","ASSEMBLY_ADMIN"].map(r=><TouchableOpacity key={r} onPress={()=>setNuRole(r)} style={[styles.chip,nuRole===r&&styles.chipActive]}><Text style={[styles.chipText,nuRole===r&&styles.chipTextActive]}>{r.replaceAll("_"," ")}</Text></TouchableOpacity>)}</View>
        <TextInput style={styles.input} value={nuPhone} onChangeText={setNuPhone} placeholder="Phone (optional)" keyboardType="phone-pad" maxLength={10}/>
        <TextInput style={styles.input} value={nuArea} onChangeText={setNuArea} placeholder="Area (optional)"/>
        <TextInput style={styles.input} value={nuPass} onChangeText={setNuPass} placeholder="Temporary password (min 12 chars)" secureTextEntry autoCapitalize="none"/>
        {nuError ? <Text style={styles.error}>{nuError}</Text> : null}
        <Button onPress={createUser}>Create account</Button>
        <Text style={[styles.statLabel,{marginTop:10,marginBottom:6}]}>Existing accounts ({usersList?.length ?? "…"})</Text>
        {(usersList || []).map(u=><View key={u.id} style={styles.listRow}><View style={{flex:1}}><Text style={styles.rowTitle}>{u.fullName}</Text><Text style={styles.rowSub}>{u.email} · {u.phone || "no phone"}</Text></View><View style={{alignItems:"flex-end"}}><Text style={styles.status}>{u.role.replaceAll("_"," ")}</Text>{u.active ? null : <TouchableOpacity onPress={()=>activateUser(u)} style={{marginTop:6}}><Text style={[styles.link,{fontSize:11}]}>Activate</Text></TouchableOpacity>}</View></View>)}
      </>}
    </ScrollView></View></View></Modal>
    {account ? <Modal visible={accountOpen} transparent animationType="slide" onRequestClose={closeAccount}><View style={styles.modalShade}><View style={styles.modal}><ScrollView style={{maxHeight:600}} showsVerticalScrollIndicator={false}>
      <View style={styles.modalHead}><Text style={[styles.modalTitle,{marginBottom:0}]}>My revenue dashboard</Text><TouchableOpacity onPress={closeAccount}><Text style={styles.link}>Close</Text></TouchableOpacity></View>
      <View style={styles.officerRow}><View style={styles.avatar}><Text style={styles.avatarText}>{accountInitials}</Text></View><View style={{flex:1}}><Text style={styles.rowTitle}>{account.name}</Text><Text style={styles.rowSub}>{account.type} · {account.area}</Text><Text style={styles.muted}>Account {account.id}{account.tin ? ` · TIN ${account.tin}` : ""} · since {account.since}</Text></View></View>
      {editingProfile ? <>
        <Text style={[styles.rowSub,{marginTop:10}]}>Contact details for this demo account</Text>
        <TextInput style={[styles.input,{marginTop:10}]} value={profilePhone} onChangeText={(t)=>{setProfilePhone(t.replace(/[^0-9]/g,"").slice(0,10));setProfileError("");}} placeholder="Contact phone e.g. 0241234567" keyboardType="phone-pad" maxLength={10}/>
        <TextInput style={styles.input} value={profileEmail} onChangeText={(t)=>{setProfileEmail(t);setProfileError("");}} placeholder="Email address" keyboardType="email-address" autoCapitalize="none" autoCorrect={false}/>
        <TextInput style={styles.input} value={profileArea} onChangeText={(t)=>{setProfileArea(t);setProfileError("");}} placeholder="Electoral area"/>
        {profileError ? <Text style={styles.error}>{profileError}</Text> : null}
        <Button onPress={saveProfile}>Save profile</Button>
        <Button secondary onPress={()=>{setEditingProfile(false);setProfileError("");}}>Cancel edit</Button>
      </> : <>
        <Text style={[styles.rowSub,{marginTop:10}]}>{account.phone} · {account.email}</Text>
        <TouchableOpacity onPress={startEditProfile} style={styles.inlineLink}><Text style={styles.link}>Manage profile</Text></TouchableOpacity>
      </>}
      <View style={styles.statGrid}><Stat label="Outstanding" value={`GH₵ ${accountOutstanding}`} change={accountDue.length ? `${accountDue.length} bill${accountDue.length===1?"":"s"} due` : "No bills due"}/><Stat label="Paid on account" value={`GH₵ ${accountPaidTotal}`} change={`${accountHistory.length} receipt${accountHistory.length===1?"":"s"}`}/></View>
      <Text style={styles.modalSection}>My bills</Text>
      {accountBills.map(b=><View key={b.ref} style={styles.listRow}><View style={{flex:1}}><Text style={styles.rowTitle}>{b.category}</Text><Text style={styles.rowSub}>{b.ref} · {b.period}</Text><Text style={styles.muted}>{b.holder}</Text></View><View style={{alignItems:"flex-end"}}><Text style={styles.amount}>GH₵ {b.amount}</Text>{b.status==="Paid" ? <Text style={[styles.status,{marginTop:6}]}>Paid</Text> : <TouchableOpacity onPress={()=>payAccountBill(b)} style={styles.payChip}><Text style={styles.payChipText}>Pay</Text></TouchableOpacity>}</View></View>)}
      <Text style={styles.modalSection}>Receipts and payment history</Text>
      {accountHistory.map(h=><View key={h.ref} style={styles.listRow}><View style={{flex:1}}><Text style={styles.rowTitle}>{h.category}</Text><Text style={styles.rowSub}>{h.ref} · {h.billRef}</Text><Text style={styles.muted}>{h.date}{h.network ? ` · ${h.network}` : ""}</Text></View><View style={{alignItems:"flex-end"}}><Text style={styles.amount}>GH₵ {h.amount}</Text><Text style={[styles.status,{marginTop:6}]}>Paid</Text></View></View>)}
      {!editingProfile && <Button onPress={closeAccount}>Done</Button>}
      <Text style={styles.note}>Account data is stored in the Assembly API. Payments are simulated and marked TEST.</Text>
    </ScrollView></View></View></Modal> : null}
    <Modal visible={assignOpen} transparent animationType="slide" onRequestClose={() => setAssignOpen(false)}><View style={styles.modalShade}><View style={styles.modal}><ScrollView style={{maxHeight:600}} showsVerticalScrollIndicator={false}>
      <Text style={styles.modalTitle}>Assign tasks</Text>
      <Text style={[styles.statLabel,{marginBottom:6}]}>Field officer</Text>
      {officers.map(o=><TouchableOpacity key={o.id} onPress={()=>{setAssignOfficer(o.id);setAssignError("");}} style={[styles.listRow,{paddingVertical:10}]}><View style={{flex:1}}><Text style={styles.rowTitle}>{o.name}</Text><Text style={styles.rowSub}>{o.role} · {o.area}</Text></View><Text style={[styles.status,assignOfficer===o.id?{color:C.blue,backgroundColor:"#EAF1FB"}:styles.statusIdle]}>{assignOfficer===o.id ? "Selected" : "Select"}</Text></TouchableOpacity>)}
      <Text style={[styles.statLabel,{marginTop:4,marginBottom:6}]}>Tasks · select one or more</Text>
      {issues.filter(i=>i.status!=="Resolved").map(i=><TouchableOpacity key={i.id} onPress={()=>{toggleTask(i.id);setAssignError("");}} style={[styles.listRow,{paddingVertical:10}]}><View style={[styles.check,selectedTasks.includes(i.id)&&styles.checkOn]}><Text style={styles.checkText}>{selectedTasks.includes(i.id) ? "✓" : ""}</Text></View><View style={{flex:1}}><Text style={styles.rowTitle}>{i.title}</Text><Text style={styles.rowSub}>{i.area} · {i.status}{i.assignee ? ` · ${i.assignee}` : ""}</Text></View></TouchableOpacity>)}
      {assignError ? <Text style={styles.error}>{assignError}</Text> : null}
      <Button onPress={assignTasks}>{selectedTasks.length ? `Assign ${selectedTasks.length} task${selectedTasks.length===1?"":"s"}` : "Assign tasks"}</Button>
      <Button secondary onPress={()=>setAssignOpen(false)}>Cancel</Button>
      <Text style={styles.note}>The officer receives an in-app notification in the Assembly API. No push service is used.</Text>
    </ScrollView></View></View></Modal>
    <Modal visible={payOpen} transparent animationType="slide" onRequestClose={closePay}><View style={styles.modalShade}><View style={styles.modal}>
      {payStep!=="receipt" && <Text style={styles.modalTitle}>{payStep==="lookup" ? "Pay revenue" : payFromAccount ? `Pay for ${account.name}` : "Pay with mobile money"}</Text>}
      {payStep==="lookup" && <>
        <Text style={styles.rowSub}>Enter the reference on your Assembly bill or demand notice.</Text>
        <TextInput style={[styles.input,{marginTop:12}]} value={billRef} onChangeText={(t)=>{setBillRef(t);setPayError("");}} placeholder="Bill reference e.g. AYA-2026-10482" autoCapitalize="characters" autoCorrect={false}/>
        {payError ? <Text style={styles.error}>{payError}</Text> : null}
        <Button onPress={()=>findBill()}>Find bill</Button>
        <Text style={styles.rowSub}>Sample bills</Text>
        {bills.map(b=><TouchableOpacity key={b.ref} onPress={()=>findBill(b.ref)} style={styles.listRow}><View style={{flex:1}}><Text style={styles.rowTitle}>{b.ref}</Text><Text style={styles.rowSub}>{b.category} · {b.holder}</Text></View><Text style={[styles.status,b.status!=="Paid"&&{color:"#A36B16",backgroundColor:"#FFF4DE"}]}>{b.status==="Paid" ? "Paid" : "Due"}</Text></TouchableOpacity>)}
        <Button secondary onPress={closePay}>Cancel</Button>
      </>}
      {payStep==="pay" && <>
        <Card style={{marginBottom:12}}><Text style={styles.cardTitle}>{bill.category}</Text><Text style={styles.rowSub}>{bill.holder}</Text><Text style={styles.rowSub}>Bill {bill.ref} · {bill.period}</Text><Text style={styles.amount}>GH₵ {bill.amount.toFixed(2)}</Text></Card>
        <Text style={styles.statLabel}>Mobile money network</Text>
        <View style={styles.chips}>{["MTN MoMo","Telecel Cash","AT Money"].map(n=><TouchableOpacity key={n} onPress={()=>{setNetwork(n);setPayError("");}} style={[styles.chip,network===n&&styles.chipActive]}><Text style={[styles.chipText,network===n&&styles.chipTextActive]}>{n}</Text></TouchableOpacity>)}</View>
        <TextInput style={styles.input} value={phone} onChangeText={(t)=>{setPhone(t.replace(/[^0-9]/g,"").slice(0,10));setPayError("");}} placeholder="Mobile money number e.g. 0241234567" keyboardType="phone-pad" maxLength={10}/>
        {payError ? <Text style={styles.error}>{payError}</Text> : null}
        {paying ? <Card><Text style={styles.cardTitle}>Awaiting approval</Text><Text style={styles.rowSub}>Demo prompt sent to {maskPhone(phone)} on {network}. No real charge is made.</Text></Card> : <Button onPress={payBill}>Pay GH₵ {bill.amount.toFixed(2)}</Button>}
        {!paying && !payFromAccount && <Button secondary onPress={()=>{setPayStep("lookup");setPayError("");}}>Back to bill lookup</Button>}
        {!paying && payFromAccount && <Button secondary onPress={closePay}>Back to my account</Button>}
      </>}
      {payStep==="receipt" && <>
        <Text style={styles.modalTitle}>SMART AYAWASO</Text>
        <Text style={styles.receiptFlag}>SIMULATED PAYMENT · NOT VALID</Text>
        <Text style={styles.rowTitle}>Demo payment receipt</Text>
        <Text style={styles.rowSub}>Reference: {payment.ref}</Text>
        <Text style={styles.amount}>GH₵ {payment.amount.toFixed(2)}</Text>
        <Text style={styles.rowSub}>{payment.category} · Bill {payment.billRef}</Text>
        <Text style={styles.rowSub}>{payment.network} · {payment.phone}</Text>
        <Text style={styles.rowSub}>Paid {payment.date}</Text>
        <Button onPress={closePay}>Done</Button>
      </>}
    </View></View></Modal>
    <Modal visible={openOpp !== null} transparent animationType="slide" onRequestClose={()=>setOpenOpp(null)}><View style={styles.modalShade}><View style={styles.modal}><ScrollView style={{maxHeight:600}} showsVerticalScrollIndicator={false}>
      <Text style={styles.modalTitle}>{openOpp !== null ? opportunities[openOpp].title : ""}</Text>
      <Text style={styles.rowSub}>{openOpp !== null ? opportunities[openOpp].desc : ""}</Text>
      <View style={{marginTop:14}}><Text style={styles.statLabel}>Deadline</Text><Text style={styles.rowTitle}>{openOpp !== null ? opportunities[openOpp].deadline : ""}</Text></View>
      <View style={{marginTop:10}}><Text style={styles.statLabel}>Contact</Text><Text style={styles.rowTitle}>{openOpp !== null ? opportunities[openOpp].contact : ""}</Text></View>
      <Text style={styles.note}>Demo information only — verify with the Assembly before applying.</Text>
      <Button secondary onPress={()=>setOpenOpp(null)}>Close</Button>
    </ScrollView></View></View></Modal>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
 safe:{flex:1,backgroundColor:C.bg},header:{backgroundColor:C.white,borderBottomWidth:1,borderBottomColor:C.line},headerRow:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:17,paddingTop:12,paddingBottom:14},
 brandRow:{flexDirection:"row",alignItems:"center",flexShrink:1},brand:{fontSize:19,fontFamily:"Tahoma",fontWeight:"700",color:GH.green,letterSpacing:0.5},brandSub:{fontSize:9,fontFamily:"Tahoma",fontWeight:"700",color:"#000000",letterSpacing:1.4,marginTop:4},headerTag:{borderWidth:1,borderColor:GH.green,borderRadius:6,paddingHorizontal:8,paddingVertical:4,flexShrink:0},headerTagText:{fontSize:10,color:GH.green,fontWeight:"800",letterSpacing:1},
 body:{flex:1},greeting:{fontSize:24,fontWeight:"900",color:C.ink,marginBottom:4},subGreeting:{fontSize:13,color:C.muted,marginBottom:17},statGrid:{flexDirection:"row",flexWrap:"wrap",gap:10,marginBottom:18},card:{backgroundColor:C.white,borderRadius:13,padding:14,marginBottom:10,borderWidth:1,borderColor:C.line},statLabel:{fontSize:11,color:C.muted,fontWeight:"600"},statValue:{fontSize:21,fontWeight:"900",color:C.navy,marginTop:7},statChange:{fontSize:10,color:C.green,marginTop:4},sectionHead:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginTop:9,marginBottom:10},sectionTitle:{fontSize:16,fontWeight:"800",color:C.ink},link:{fontSize:12,color:C.blue,fontWeight:"700"},linkRow:{alignSelf:"flex-start",marginTop:-2,marginBottom:10},chartHead:{flexDirection:"row",justifyContent:"space-between"},cardTitle:{fontWeight:"800",color:C.ink,fontSize:14},muted:{fontSize:10,color:C.muted},chart:{height:125,flexDirection:"row",alignItems:"flex-end",justifyContent:"space-around",paddingTop:12},barCol:{alignItems:"center",justifyContent:"flex-end",height:110},bar:{width:22,backgroundColor:C.gold,borderRadius:5},barLabel:{fontSize:9,color:C.muted,marginTop:6},listRow:{backgroundColor:C.white,borderRadius:11,borderWidth:1,borderColor:C.line,padding:13,marginBottom:8,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},rowTitle:{fontSize:13,fontWeight:"800",color:C.ink},rowSub:{fontSize:11,color:C.muted,marginTop:4,flexShrink:1},status:{fontSize:10,fontWeight:"800",color:C.green,backgroundColor:"#E7F5EE",paddingHorizontal:8,paddingVertical:5,borderRadius:20,overflow:"hidden"},amount:{fontSize:14,fontWeight:"900",color:C.navy},note:{fontSize:10,color:C.muted,textAlign:"center",marginTop:15,marginBottom:8},button:{backgroundColor:C.navy,borderRadius:10,paddingVertical:13,paddingHorizontal:16,alignItems:"center",marginBottom:12},buttonSecondary:{backgroundColor:C.white,borderWidth:1,borderColor:C.line},buttonSmall:{paddingVertical:9,alignSelf:"flex-start",marginTop:10},buttonText:{color:C.white,fontSize:13,fontWeight:"800"},buttonSecondaryText:{color:C.navy},search:{backgroundColor:C.white,borderColor:C.line,borderWidth:1,borderRadius:10,paddingHorizontal:13,paddingVertical:12,marginBottom:12,fontSize:13},navWrap:{backgroundColor:C.white,borderBottomWidth:1,borderColor:C.line,paddingVertical:7},nav:{paddingHorizontal:8,alignItems:"center",minHeight:42},navItem:{paddingVertical:10,paddingHorizontal:12,borderRadius:9,marginHorizontal:3},navActive:{backgroundColor:C.navy},navText:{fontSize:11,color:C.muted,fontWeight:"700"},navTextActive:{color:C.gold},modalShade:{flex:1,backgroundColor:"rgba(5,12,25,0.58)",justifyContent:"center",padding:20},modal:{backgroundColor:C.white,borderRadius:16,padding:20},modalTitle:{fontSize:19,fontFamily:"Tahoma",fontWeight:"700",color:C.navy,marginBottom:15},input:{borderWidth:1,borderColor:C.line,borderRadius:9,padding:12,marginBottom:10,fontSize:13},receiptFlag:{color:C.red,fontSize:10,fontWeight:"900",letterSpacing:1,marginBottom:15},error:{fontSize:11,color:C.red,marginTop:-2,marginBottom:10},chips:{flexDirection:"row",gap:8,marginTop:8,marginBottom:12},chip:{flex:1,alignItems:"center",borderWidth:1,borderColor:C.line,borderRadius:9,paddingVertical:10,backgroundColor:C.white},chipActive:{backgroundColor:C.navy,borderColor:C.navy},chipText:{fontSize:10,fontWeight:"800",color:C.muted},chipTextActive:{color:C.gold},photoWrap:{marginBottom:10,position:"relative"},photo:{width:"100%",height:150,borderRadius:10,backgroundColor:C.line},photoRemove:{position:"absolute",top:8,right:8,backgroundColor:"rgba(16,29,53,0.8)",borderRadius:14,paddingHorizontal:10,paddingVertical:5},photoRemoveText:{color:C.white,fontSize:10,fontWeight:"800"},photoPick:{borderWidth:1,borderStyle:"dashed",borderColor:"#C9D2DF",borderRadius:10,padding:12,marginBottom:10,backgroundColor:"#FAFBFD"},photoHint:{fontSize:11,color:C.muted,textAlign:"center",marginBottom:8},photoRow:{flexDirection:"row",gap:8},photoChip:{flex:1,alignItems:"center",borderWidth:1,borderColor:C.line,borderRadius:9,paddingVertical:9,backgroundColor:C.white},photoChipText:{fontSize:11,fontWeight:"800",color:C.navy},thumb:{width:46,height:46,borderRadius:8,marginRight:10,backgroundColor:C.line},gpsBox:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",borderWidth:1,borderColor:C.line,borderRadius:9,padding:12,marginBottom:8,backgroundColor:"#FAFBFD"},gpsText:{fontSize:11,fontWeight:"700",color:C.ink,flexShrink:1,marginRight:8},gpsHint:{fontSize:10,color:C.muted,marginTop:-2,marginBottom:10},officerRow:{flexDirection:"row",alignItems:"center"},avatar:{width:40,height:40,borderRadius:20,backgroundColor:"#F7EEDB",alignItems:"center",justifyContent:"center",marginRight:12},avatarText:{color:C.navy,fontWeight:"900"},officerAlert:{fontSize:10,color:"#A36B16",fontWeight:"700",marginTop:3},statusIdle:{color:C.muted,backgroundColor:C.bg},statusRead:{color:C.green,backgroundColor:"#E7F5EE"},check:{width:22,height:22,borderRadius:6,borderWidth:1,borderColor:"#C9D2DF",marginRight:10,alignItems:"center",justifyContent:"center",backgroundColor:C.white},checkOn:{backgroundColor:C.navy,borderColor:C.navy},checkText:{color:C.gold,fontWeight:"900",fontSize:12},modalHead:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginBottom:15},inlineLink:{alignSelf:"flex-start",marginTop:8},payChip:{backgroundColor:C.navy,borderRadius:8,paddingHorizontal:12,paddingVertical:6,marginTop:6},payChipText:{color:C.gold,fontSize:10,fontWeight:"800"},statusWarn:{color:"#A36B16",backgroundColor:"#FFF4DE"},modalSection:{fontSize:14,fontWeight:"800",color:C.ink,marginTop:16,marginBottom:9},restrictBar:{backgroundColor:"#FFF4DE",borderBottomWidth:1,borderColor:"#F0D9A8",paddingHorizontal:16,paddingVertical:9,flexDirection:"row",alignItems:"center",gap:10},restrictText:{flex:1,fontSize:11,color:"#A36B16",fontWeight:"700"},restrictDismiss:{fontSize:11,color:C.muted,fontWeight:"700"},restrictAction:{fontSize:11,color:C.blue,fontWeight:"800"}
});
