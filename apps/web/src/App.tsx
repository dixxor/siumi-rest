import { Route, Routes } from "react-router-dom";
import AdminDashboard from "./AdminDashboard";
import HomePage from "./HomePage";
export default function App() { return <Routes><Route path="/admin/*" element={<AdminDashboard />} /><Route path="*" element={<HomePage />} /></Routes>; }
