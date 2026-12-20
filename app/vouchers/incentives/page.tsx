"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { format, startOfMonth, endOfMonth, subMonths } from "date-fns";
import {
  evaluateExecutiveIncentive,
  getCalendarMonthWindow,
  type IncentiveConfig,
  type Slab,
} from "@/lib/voucherIncentiveEngine";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowLeft,
  ChevronRight,
  Users,
  Settings2,
  History,
  UserPlus,
  Edit2,
  BarChart3,
  Loader2,
  Save,
  Plus,
  Trash2,
  Award,
  IndianRupee,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  CalendarDays,
  Link2Off,
} from "lucide-react";

const DEFAULT_CONFIG: IncentiveConfig = {
  l1_min_vouchers: 200,
  l1_exec_rate: 22.5,
  buddy_rate: 20,
  buddy_cap_vouchers: 200,
  l2_duration_months: 6,
  l2_min_vouchers: 200,
  l2_rate: 22.5,
  l3_slabs: [
    { min: 1, max: 199, rate: 0 },
    { min: 200, max: 249, rate: 10 },
    { min: 250, max: 299, rate: 15 },
    { min: 300, max: 349, rate: 20 },
    { min: 350, max: 399, rate: 22.5 },
    { min: 400, max: 799, rate: 25 },
    { min: 800, max: 999, rate: 30 },
    { min: 1000, max: null, rate: 35 },
  ],
};

const LEVEL_LABELS: Record<string, { label: string; color: string }> = {
  level_1_probation: { label: "L1: Probation (Buddy)", color: "bg-amber-50 text-amber-700 border-amber-200" },
  level_2_growth: { label: "L2: Growth (2-6 Mo)", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  level_3_senior: { label: "L3: Senior (6+ Mo)", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

export default function VoucherIncentivesPage() {
  const { appUser } = useAuth();

  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("executives");

  // Core Data
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [execProfiles, setExecProfiles] = useState<any[]>([]);
  const [paidDistributions, setPaidDistributions] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [config, setConfig] = useState<IncentiveConfig>(DEFAULT_CONFIG);
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  // Enroll / Import Modal
  const [isEnrollOpen, setIsEnrollOpen] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [buddySearchQuery, setBuddySearchQuery] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [enrollForm, setEnrollForm] = useState({
    user_id: "",
    joining_date: format(new Date(), "yyyy-MM-dd"),
    current_level: "level_1_probation",
    buddy_trainer_id: "none",
  });

  // Edit / Override Modal
  const [editingProfile, setEditingProfile] = useState<any>(null);
  const [editForm, setEditForm] = useState({
    joining_date: "",
    current_cycle_start: "",
    current_level: "level_1_probation",
    buddy_trainer_id: "none",
    buddy_disconnected: false,
    is_eligible: true,
    reason: "",
  });

  // Report Card Modal
  const [reportProfile, setReportProfile] = useState<any>(null);

  const fetchData = async () => {
    if (!appUser?.company_id) return;
    setIsLoading(true);
    try {
      const sixMonthsAgo = subMonths(startOfMonth(new Date()), 5).toISOString();

      // 1. Get user IDs belonging to this company
      const { data: appUsersData, error: appUsersErr } = await supabase
        .from("app_users")
        .select("user_id, role")
        .eq("company_id", appUser.company_id);

      if (appUsersErr) throw appUsersErr;

      const companyUserIds = (appUsersData || []).map((u) => u.user_id);

      // 2. Fetch their profiles + the rest of the incentive data in parallel
      const [usersRes, profilesRes, configRes, distRes, logsRes] = await Promise.all([
        companyUserIds.length > 0
          ? supabase
              .from("profiles")
              .select("id, full_name, email, role, is_active")
              .in("id", companyUserIds)
              .order("full_name", { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        supabase
          .from("voucher_incentive_profiles")
          .select("*, user:profiles!user_id(id, full_name, email, role), buddy:profiles!buddy_trainer_id(id, full_name)")
          .eq("company_id", appUser.company_id)
          .order("created_at", { ascending: false }),
        supabase
          .from("voucher_incentive_config")
          .select("*")
          .eq("company_id", appUser.company_id)
          .maybeSingle(),
          supabase
          .from("voucher_distributions")
          .select("id, sales_executive_id, reference_person_id, incentive_profile_id, quantity, total_amount, payment_status, payment_received_at, created_at, voucher_distributors(distributor_name)")
          .eq("company_id", appUser.company_id)
          .eq("payment_status", "paid")
          .not("payment_received_at", "is", null)
          .gte("payment_received_at", sixMonthsAgo),
        supabase
          .from("voucher_incentive_audit_logs")
          .select("*, target:profiles!target_user_id(full_name), actor:profiles!changed_by(full_name)")
          .eq("company_id", appUser.company_id)
          .order("created_at", { ascending: false })
          .limit(100),
      ]);

      if (usersRes.error) console.error("Profiles fetch error:", usersRes.error);
      if (usersRes.data) setAllUsers(usersRes.data);
      if (profilesRes.data) setExecProfiles(profilesRes.data);
      if (configRes.data) {
        setConfig({
          l1_min_vouchers: Number(configRes.data.l1_min_vouchers),
          l1_exec_rate: Number(configRes.data.l1_exec_rate),
          buddy_rate: Number(configRes.data.buddy_rate),
          buddy_cap_vouchers: Number(configRes.data.buddy_cap_vouchers),
          l2_duration_months: Number(configRes.data.l2_duration_months),
          l2_min_vouchers: Number(configRes.data.l2_min_vouchers),
          l2_rate: Number(configRes.data.l2_rate),
          l3_slabs: Array.isArray(configRes.data.l3_slabs) ? configRes.data.l3_slabs : DEFAULT_CONFIG.l3_slabs,
        });
      }
      if (distRes.data) setPaidDistributions(distRes.data);
      if (logsRes.data) setAuditLogs(logsRes.data);
    } catch (err: any) {
      toast.error("Failed to load incentive data: " + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [appUser?.company_id]);

  // Users not yet enrolled
  const unenrolledUsers = useMemo(() => {
    const enrolledIds = new Set(execProfiles.map((p) => p.user_id));
    return allUsers.filter((u) => !enrolledIds.has(u.id));
  }, [allUsers, execProfiles]);

  const filteredUnenrolledUsers = useMemo(() => {
    const q = userSearchQuery.trim().toLowerCase();
    if (!q) return unenrolledUsers;
    return unenrolledUsers.filter(
      (u) =>
        (u.full_name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.role || "").toLowerCase().includes(q)
    );
  }, [unenrolledUsers, userSearchQuery]);

  const filteredBuddyUsers = useMemo(() => {
    const q = buddySearchQuery.trim().toLowerCase();
    return allUsers.filter((u) => {
      if (u.id === enrollForm.user_id) return false;
      if (!q) return true;
      return (
        (u.full_name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.role || "").toLowerCase().includes(q)
      );
    });
  }, [allUsers, enrollForm.user_id, buddySearchQuery]);

  // Compute live performance & incentives for every enrolled executive
  const getMemberName = (row: any) => row?.user?.full_name || row?.full_name || "Unknown";

  const matchesProfileDistribution = (dist: any, prof: any) => {
    if (dist.incentive_profile_id && dist.incentive_profile_id === prof.id) return true;
    if (prof.user_id && dist.sales_executive_id === prof.user_id) return true;
    if (dist.reference_person_id && dist.reference_person_id === prof.id) return true;
    return false;
  };

  // Compute live performance & incentives for every enrolled member (staff + intro agents)
  const evaluatedRows = useMemo(() => {
    const now = new Date();
    const monthStart = startOfMonth(now);
    const monthEnd = endOfMonth(now);

    const baseMap: Record<string, any> = {};
    const userIdToProfileId: Record<string, string> = {};

    execProfiles.forEach((prof) => {
      if (prof.user_id) userIdToProfileId[prof.user_id] = prof.id;

      const window =
        prof.current_level === "level_1_probation"
          ? getCalendarMonthWindow(prof.current_cycle_start || prof.joining_date)
          : { start: monthStart, end: monthEnd };

      const windowDists = paidDistributions.filter((d) => {
        if (!matchesProfileDistribution(d, prof)) return false;
        const paidAt = new Date(d.payment_received_at);
        return paidAt >= window.start && paidAt <= window.end;
      });

      const paidCount = windowDists.reduce((sum, d) => sum + (Number(d.quantity) || 0), 0);
      const evaluation = evaluateExecutiveIncentive(prof, paidCount, config, now);

      baseMap[prof.id] = {
        ...prof,
        window,
        windowDists,
        paidCount,
        evaluation,
        buddyBonusEarned: 0,
        traineesQualified: [] as string[],
      };
    });

    // Credit Buddy Trainer bonuses to their trainer's row
    Object.values(baseMap).forEach((row: any) => {
      const trainerProfileId = row.buddy_trainer_id ? userIdToProfileId[row.buddy_trainer_id] : null;
      if (row.evaluation.buddyIncentive > 0 && trainerProfileId && baseMap[trainerProfileId]) {
        baseMap[trainerProfileId].buddyBonusEarned += row.evaluation.buddyIncentive;
        baseMap[trainerProfileId].traineesQualified.push(getMemberName(row));
      }
    });

    return Object.values(baseMap);
  }, [execProfiles, paidDistributions, config]);

  // Audit logger helper
  const logAudit = async (actionType: string, targetUserId: string | null, oldVal: any, newVal: any, reason?: string) => {
    await supabase.from("voucher_incentive_audit_logs").insert({
      company_id: appUser?.company_id,
      target_user_id: targetUserId,
      action_type: actionType,
      old_value: oldVal,
      new_value: newVal,
      reason: reason || null,
      changed_by: appUser?.id,
    });
  };

  // 1. Enroll ERP User
  const handleEnrollUser = async () => {
    if (!enrollForm.user_id || !enrollForm.joining_date) {
      return toast.error("Select a user and joining date.");
    }
    setIsSubmitting(true);
    try {
      const payload = {
        company_id: appUser?.company_id,
        user_id: enrollForm.user_id,
        joining_date: enrollForm.joining_date,
        current_cycle_start: enrollForm.joining_date,
        current_level: enrollForm.current_level,
        buddy_trainer_id: enrollForm.buddy_trainer_id !== "none" ? enrollForm.buddy_trainer_id : null,
        buddy_disconnected: enrollForm.current_level !== "level_1_probation",
        is_eligible: true,
      };

      const { error } = await supabase.from("voucher_incentive_profiles").insert(payload);
      if (error) throw error;

      await logAudit("ENROLLED", enrollForm.user_id, null, payload, "Imported from ERP users");
      toast.success("Executive enrolled in incentive scheme.");
      setIsEnrollOpen(false);
      setEnrollForm({
        user_id: "",
        joining_date: format(new Date(), "yyyy-MM-dd"),
        current_level: "level_1_probation",
        buddy_trainer_id: "none",
      });
      fetchData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 2. Save Profile Override / Level Change
  const handleSaveOverride = async () => {
    if (!editingProfile) return;
    setIsSubmitting(true);
    try {
      const newBuddyId = editForm.buddy_trainer_id !== "none" ? editForm.buddy_trainer_id : null;
      const updates = {
        joining_date: editForm.joining_date,
        current_cycle_start: editForm.current_cycle_start,
        current_level: editForm.current_level,
        buddy_trainer_id: newBuddyId,
        buddy_disconnected: editForm.buddy_disconnected,
        buddy_disconnected_at:
          editForm.buddy_disconnected && !editingProfile.buddy_disconnected
            ? new Date().toISOString()
            : editingProfile.buddy_disconnected_at,
        is_eligible: editForm.is_eligible,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from("voucher_incentive_profiles")
        .update(updates)
        .eq("id", editingProfile.id);
      if (error) throw error;

      const actionType =
        editingProfile.is_eligible !== editForm.is_eligible
          ? editForm.is_eligible
            ? "ACCESS_RESTORED"
            : "ACCESS_REVOKED"
          : editingProfile.current_level !== editForm.current_level
          ? "LEVEL_CHANGE"
          : "BUDDY_CHANGED";

      await logAudit(
        actionType,
        editingProfile.user_id,
        {
          level: editingProfile.current_level,
          is_eligible: editingProfile.is_eligible,
          buddy_trainer_id: editingProfile.buddy_trainer_id,
          buddy_disconnected: editingProfile.buddy_disconnected,
        },
        updates,
        editForm.reason || "Manual admin update"
      );

      toast.success("Executive profile updated.");
      setEditingProfile(null);
      fetchData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 3. Save Thresholds & Slabs Config
  const handleSaveConfig = async () => {
    if (!appUser?.company_id) return;
    setIsSavingConfig(true);
    try {
      const payload = {
        company_id: appUser.company_id,
        ...config,
        updated_by: appUser.id,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from("voucher_incentive_config")
        .upsert(payload, { onConflict: "company_id" });
      if (error) throw error;

      await logAudit("CONFIG_UPDATED", null, null, config, "Updated incentive thresholds & slabs");
      toast.success("Incentive rules & slabs saved.");
      fetchData();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setIsSavingConfig(false);
    }
  };

  // Build 6-month chart data for the selected Report Card executive
  const reportChartData = useMemo(() => {
    if (!reportProfile) return [];
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = subMonths(new Date(), i);
      const start = startOfMonth(d);
      const end = endOfMonth(d);
      const count = paidDistributions
        .filter((dist) => {
          if (!matchesProfileDistribution(dist, reportProfile)) return false;
          const paidAt = new Date(dist.payment_received_at);
          return paidAt >= start && paidAt <= end;
        })
        .reduce((sum, dist) => sum + (Number(dist.quantity) || 0), 0);
      months.push({ label: format(d, "MMM yy"), count });
    }
    return months;
  }, [reportProfile, paidDistributions]);

  const maxChartCount = Math.max(...reportChartData.map((m) => m.count), config.l1_min_vouchers, 100);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fafafa]">
        <Loader2 className="w-8 h-8 animate-spin text-zinc-400" />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#fafafa] font-sans pb-16">
      {/* HEADER */}
      <header className="sticky top-0 z-40 w-full bg-white/80 backdrop-blur-md border-b border-zinc-200 px-4 h-12 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <Link href="/vouchers">
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <ArrowLeft className="h-4 w-4 text-zinc-500" />
            </Button>
          </Link>
          <Separator orientation="vertical" className="h-4" />
          <nav className="flex items-center gap-1.5 text-[13px]">
            <Link href="/vouchers" className="text-zinc-500 hover:text-zinc-900 font-medium">
              Vouchers
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
            <span className="font-semibold text-zinc-900">Incentive Management</span>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" className="h-8 text-xs text-zinc-500" onClick={fetchData}>
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh
          </Button>
          <Button
            size="sm"
            className="h-8 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            onClick={() => setIsEnrollOpen(true)}
          >
            <UserPlus className="w-3.5 h-3.5 mr-1.5" /> Import ERP User
          </Button>
        </div>
      </header>

      <main className="p-4 md:p-6 max-w-[1400px] w-full mx-auto space-y-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="bg-white border border-zinc-200 p-1 rounded-xl">
            <TabsTrigger value="executives" className="text-xs font-semibold">
              <Users className="w-3.5 h-3.5 mr-1.5" /> Executives & Report Cards ({evaluatedRows.length})
            </TabsTrigger>
            <TabsTrigger value="rules" className="text-xs font-semibold">
              <Settings2 className="w-3.5 h-3.5 mr-1.5" /> Rules & Slabs Config
            </TabsTrigger>
            <TabsTrigger value="audit" className="text-xs font-semibold">
              <History className="w-3.5 h-3.5 mr-1.5" /> Audit Trail ({auditLogs.length})
            </TabsTrigger>
          </TabsList>

          {/* ================================================================= */}
          {/* TAB 1: EXECUTIVES & REPORT CARDS                                  */}
          {/* ================================================================= */}
          <TabsContent value="executives" className="space-y-4">
            <Card className="border-zinc-200 shadow-sm bg-white overflow-hidden">
              <Table>
                <TableHeader className="bg-zinc-50 border-b border-zinc-200">
                  <TableRow>
                    <TableHead className="text-[10px] font-bold uppercase text-zinc-500">Executive</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase text-zinc-500">Joining Date</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase text-zinc-500">Level</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase text-zinc-500">Buddy Trainer</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase text-zinc-500 text-center">Paid Vouchers</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase text-zinc-500 text-right">Est. Payout</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase text-zinc-500 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {evaluatedRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-16 text-xs text-zinc-400">
                        No sales executives enrolled yet. Click &quot;Import ERP User&quot; to get started.
                      </TableCell>
                    </TableRow>
                  ) : (
                    evaluatedRows.map((row: any) => {
                      const lvl = LEVEL_LABELS[row.current_level] || LEVEL_LABELS.level_1_probation;
                      const totalEst = row.evaluation.selfIncentive + row.buddyBonusEarned;
                      const target = row.current_level === "level_1_probation" ? config.l1_min_vouchers : config.l2_min_vouchers;
                      const pct = Math.min(100, Math.round((row.paidCount / Math.max(1, target)) * 100));

                      return (
                        <TableRow key={row.id} className={!row.is_eligible ? "opacity-50 bg-zinc-50" : "hover:bg-zinc-50/50"}>
                         <TableCell>
                            <div className="font-semibold text-xs text-zinc-900 flex items-center gap-1.5">
                              {getMemberName(row)}
                              {row.member_type === "intro_agent" && (
                                <Badge variant="outline" className="text-[9px] px-1.5 py-0 bg-emerald-50 text-emerald-700 border-emerald-200">
                                  Intro Agent
                                </Badge>
                              )}
                              {!row.is_eligible && (
                                <Badge variant="destructive" className="text-[9px] px-1.5 py-0">
                                  Revoked
                                </Badge>
                              )}
                            </div>
                            <span className="text-[10px] text-zinc-400 uppercase">
                              {row.member_type === "intro_agent"
                                ? row.phone || "External Agent"
                                : row.user?.role || "Staff"}
                            </span>
                          </TableCell>
                          <TableCell className="text-xs font-mono text-zinc-600">
                            {format(new Date(row.joining_date), "dd MMM yyyy")}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={`text-[10px] font-semibold ${lvl.color}`}>
                              {lvl.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">
                            {row.buddy?.full_name ? (
                              <div className="flex items-center gap-1.5">
                                <span className="font-medium text-zinc-800">{row.buddy.full_name}</span>
                                {row.buddy_disconnected && (
                                  <Badge variant="secondary" className="text-[9px] px-1 py-0">
                                    Disconnected
                                  </Badge>
                                )}
                              </div>
                            ) : (
                              <span className="text-zinc-400 italic">None</span>
                            )}
                          </TableCell>
                          <TableCell className="w-[150px]">
                            <div className="flex flex-col items-center gap-1">
                              <span className="text-xs font-bold text-zinc-900">
                                {row.paidCount} <span className="text-[10px] font-normal text-zinc-400">/ {target}</span>
                              </span>
                              <div className="w-full h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-500" : "bg-indigo-500"}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="font-bold text-xs text-emerald-700">₹{totalEst.toLocaleString("en-IN")}</div>
                            {row.buddyBonusEarned > 0 && (
                              <span className="text-[9px] text-indigo-600 font-semibold block">
                                +₹{row.buddyBonusEarned.toLocaleString("en-IN")} Buddy
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px] px-2.5"
                                onClick={() => setReportProfile(row)}
                              >
                                <BarChart3 className="w-3.5 h-3.5 mr-1 text-indigo-600" /> Report Card
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-zinc-500 hover:text-zinc-900"
                                onClick={() => {
                                  setEditingProfile(row);
                                  setEditForm({
                                    joining_date: row.joining_date,
                                    current_cycle_start: row.current_cycle_start,
                                    current_level: row.current_level,
                                    buddy_trainer_id: row.buddy_trainer_id || "none",
                                    buddy_disconnected: row.buddy_disconnected,
                                    is_eligible: row.is_eligible,
                                    reason: "",
                                  });
                                }}
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </Card>
          </TabsContent>

          {/* ================================================================= */}
          {/* TAB 2: RULES & SLABS CONFIGURATION                                */}
          {/* ================================================================= */}
          <TabsContent value="rules" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* LEVEL 1 & BUDDY */}
              <Card className="border-zinc-200 shadow-sm bg-white">
                <CardHeader className="pb-3 border-b border-zinc-100">
                  <CardTitle className="text-sm font-bold text-amber-700">Level 1: Probation & Buddy Rules</CardTitle>
                </CardHeader>
                <CardContent className="p-5 grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold uppercase text-zinc-500">Min Vouchers (1 Month)</Label>
                    <Input
                      type="number"
                      value={config.l1_min_vouchers}
                      onChange={(e) => setConfig({ ...config, l1_min_vouchers: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1.5">
                  <Label className="text-[10px] font-bold uppercase text-zinc-500">
                        Exec Rate ({(config.l1_min_vouchers || 0) + 1}+ ₹)
                  </Label>
                    <Input
                      type="number"
                      step="0.5"
                      value={config.l1_exec_rate}
                      onChange={(e) => setConfig({ ...config, l1_exec_rate: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold uppercase text-zinc-500">Buddy Rate (₹ / Voucher)</Label>
                    <Input
                      type="number"
                      step="0.5"
                      value={config.buddy_rate}
                      onChange={(e) => setConfig({ ...config, buddy_rate: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold uppercase text-zinc-500">Buddy Cap Vouchers</Label>
                    <Input
                      type="number"
                      value={config.buddy_cap_vouchers}
                      onChange={(e) => setConfig({ ...config, buddy_cap_vouchers: Number(e.target.value) })}
                    />
                  </div>
                </CardContent>
              </Card>

              {/* LEVEL 2 */}
              <Card className="border-zinc-200 shadow-sm bg-white">
                <CardHeader className="pb-3 border-b border-zinc-100">
                  <CardTitle className="text-sm font-bold text-indigo-700">Level 2: Growth Phase (Inflated Rate)</CardTitle>
                </CardHeader>
                <CardContent className="p-5 grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold uppercase text-zinc-500">Upgrade to L3 After (Months)</Label>
                    <Input
                      type="number"
                      value={config.l2_duration_months}
                      onChange={(e) => setConfig({ ...config, l2_duration_months: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-bold uppercase text-zinc-500">Min Monthly Vouchers</Label>
                    <Input
                      type="number"
                      value={config.l2_min_vouchers}
                      onChange={(e) => setConfig({ ...config, l2_min_vouchers: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1.5 col-span-2">
                    <Label className="text-[10px] font-bold uppercase text-zinc-500">Inflated Rate (₹ / Voucher)</Label>
                    <Input
                      type="number"
                      step="0.5"
                      value={config.l2_rate}
                      onChange={(e) => setConfig({ ...config, l2_rate: Number(e.target.value) })}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* LEVEL 3 SLABS */}
            <Card className="border-zinc-200 shadow-sm bg-white">
              <CardHeader className="pb-3 border-b border-zinc-100 flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-bold text-emerald-700">Level 3: Senior Monthly Slabs (6+ Months)</CardTitle>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() =>
                    setConfig({
                      ...config,
                      l3_slabs: [...config.l3_slabs, { min: 0, max: null, rate: 0 }],
                    })
                  }
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add Slab
                </Button>
              </CardHeader>
              <CardContent className="p-5 space-y-3">
                {config.l3_slabs.map((slab: Slab, idx: number) => (
                  <div key={idx} className="grid grid-cols-4 gap-3 items-end">
                    <div className="space-y-1">
                      <Label className="text-[10px] uppercase text-zinc-400">Min Vouchers</Label>
                      <Input
                        type="number"
                        value={slab.min}
                        onChange={(e) => {
                          const updated = [...config.l3_slabs];
                          updated[idx] = { ...updated[idx], min: Number(e.target.value) };
                          setConfig({ ...config, l3_slabs: updated });
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] uppercase text-zinc-400">Max (Blank = ∞)</Label>
                      <Input
                        type="number"
                        placeholder="∞"
                        value={slab.max ?? ""}
                        onChange={(e) => {
                          const updated = [...config.l3_slabs];
                          updated[idx] = {
                            ...updated[idx],
                            max: e.target.value === "" ? null : Number(e.target.value),
                          };
                          setConfig({ ...config, l3_slabs: updated });
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[10px] uppercase text-zinc-400">Rate (₹ / Voucher)</Label>
                      <Input
                        type="number"
                        step="0.5"
                        value={slab.rate}
                        onChange={(e) => {
                          const updated = [...config.l3_slabs];
                          updated[idx] = { ...updated[idx], rate: Number(e.target.value) };
                          setConfig({ ...config, l3_slabs: updated });
                        }}
                      />
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-rose-500 hover:bg-rose-50"
                      onClick={() =>
                        setConfig({
                          ...config,
                          l3_slabs: config.l3_slabs.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ))}

                <div className="pt-4 border-t border-zinc-100 flex justify-end">
                  <Button
                    onClick={handleSaveConfig}
                    disabled={isSavingConfig}
                    className="bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold px-6"
                  >
                    {isSavingConfig ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                    Save Rules & Slabs
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ================================================================= */}
          {/* TAB 3: AUDIT TRAIL                                                */}
          {/* ================================================================= */}
          <TabsContent value="audit">
            <Card className="border-zinc-200 shadow-sm bg-white overflow-hidden">
              <Table>
                <TableHeader className="bg-zinc-50 border-b border-zinc-200">
                  <TableRow>
                    <TableHead className="text-[10px] font-bold uppercase text-zinc-500">Timestamp</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase text-zinc-500">Action</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase text-zinc-500">Target User</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase text-zinc-500">Reason</TableHead>
                    <TableHead className="text-[10px] font-bold uppercase text-zinc-500">Changed By</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-12 text-xs text-zinc-400">
                        No audit logs recorded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    auditLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs font-mono text-zinc-500">
                          {format(new Date(log.created_at), "dd MMM yy, hh:mm a")}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px] font-mono">
                            {log.action_type}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs font-semibold text-zinc-800">
                          {log.target?.full_name || "Global Config"}
                        </TableCell>
                        <TableCell className="text-xs text-zinc-600">{log.reason || "-"}</TableCell>
                        <TableCell className="text-xs text-zinc-500">{log.actor?.full_name || "System"}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Card>
          </TabsContent>
        </Tabs>
      </main>

      {/* ===================================================================== */}
      {/* MODAL 1: IMPORT / ENROLL ERP USER                                     */}
      {/* ===================================================================== */}
      <Dialog
        open={isEnrollOpen}
        onOpenChange={(open) => {
          setIsEnrollOpen(open);
          if (!open) {
            setUserSearchQuery("");
            setBuddySearchQuery("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-indigo-600" /> Import ERP User to Incentive Scheme
            </DialogTitle>
            <DialogDescription className="text-xs">
              Search and select an existing ERP user, set their joining date, and optionally attach a Buddy Trainer.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* SEARCHABLE ERP USER */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">ERP User *</Label>
              <Input
                placeholder="Type name, role, or email to filter users..."
                value={userSearchQuery}
                onChange={(e) => setUserSearchQuery(e.target.value)}
                className="h-8 text-xs bg-zinc-50"
              />
              <Select value={enrollForm.user_id} onValueChange={(v) => setEnrollForm({ ...enrollForm, user_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder={`Choose user (${filteredUnenrolledUsers.length} available)...`} />
                </SelectTrigger>
                <SelectContent className="max-h-56">
                  {filteredUnenrolledUsers.length === 0 ? (
                    <div className="py-3 px-2 text-xs text-zinc-400 text-center">No matching users found</div>
                  ) : (
                    filteredUnenrolledUsers.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.full_name} ({u.role})
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Joining Date *</Label>
                <Input
                  type="date"
                  value={enrollForm.joining_date}
                  onChange={(e) => setEnrollForm({ ...enrollForm, joining_date: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Starting Level</Label>
                <Select
                  value={enrollForm.current_level}
                  onValueChange={(v) => setEnrollForm({ ...enrollForm, current_level: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="level_1_probation">L1: Probation</SelectItem>
                    <SelectItem value="level_2_growth">L2: Growth (2-6 Mo)</SelectItem>
                    <SelectItem value="level_3_senior">L3: Senior (6+ Mo)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* SEARCHABLE BUDDY TRAINER */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Assign Buddy Trainer (Optional)</Label>
              <Input
                placeholder="Type name or role to filter buddy..."
                value={buddySearchQuery}
                onChange={(e) => setBuddySearchQuery(e.target.value)}
                className="h-8 text-xs bg-zinc-50"
              />
              <Select
                value={enrollForm.buddy_trainer_id}
                onValueChange={(v) => setEnrollForm({ ...enrollForm, buddy_trainer_id: v })}
              >
                <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent className="max-h-56">
                  <SelectItem value="none">No Buddy Trainer</SelectItem>
                  {filteredBuddyUsers.length === 0 ? (
                    <div className="py-3 px-2 text-xs text-zinc-400 text-center">No matching buddy found</div>
                  ) : (
                    filteredBuddyUsers.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.full_name} ({u.role})
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEnrollOpen(false)}>Cancel</Button>
            <Button onClick={handleEnrollUser} disabled={isSubmitting} className="bg-indigo-600 text-white">
              {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Enroll Executive
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===================================================================== */}
      {/* MODAL 2: EDIT LEVEL / ACCESS / BUDDY OVERRIDE                         */}
      {/* ===================================================================== */}
      <Dialog open={!!editingProfile} onOpenChange={(o) => !o && setEditingProfile(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              Manage: {getMemberName(editingProfile)}
            </DialogTitle>
            <DialogDescription className="text-xs">
              All changes are permanently recorded in the Audit Trail.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="flex items-center justify-between p-3 bg-zinc-50 rounded-lg border border-zinc-200">
              <div className="flex items-center gap-2">
                {editForm.is_eligible ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                )}
                <div>
                  <Label className="text-xs font-bold">Incentive Eligibility</Label>
                  <p className="text-[10px] text-zinc-500">Toggle to invoke or revoke access</p>
                </div>
              </div>
              <Switch
                checked={editForm.is_eligible}
                onCheckedChange={(v) => setEditForm({ ...editForm, is_eligible: v })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Joining Date</Label>
                <Input
                  type="date"
                  value={editForm.joining_date}
                  onChange={(e) => setEditForm({ ...editForm, joining_date: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Current Cycle Start</Label>
                <Input
                  type="date"
                  value={editForm.current_cycle_start}
                  onChange={(e) => setEditForm({ ...editForm, current_cycle_start: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Level</Label>
              <Select value={editForm.current_level} onValueChange={(v) => setEditForm({ ...editForm, current_level: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="level_1_probation">L1: Probation (Buddy)</SelectItem>
                  <SelectItem value="level_2_growth">L2: Growth (2-6 Mo)</SelectItem>
                  <SelectItem value="level_3_senior">L3: Senior (6+ Mo)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Buddy Trainer</Label>
              <Select
                value={editForm.buddy_trainer_id}
                onValueChange={(v) => setEditForm({ ...editForm, buddy_trainer_id: v })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No Buddy Trainer</SelectItem>
                  {allUsers
                    .filter((u) => u.id !== editingProfile?.user_id)
                    .map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.full_name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between p-3 bg-zinc-50 rounded-lg border border-zinc-200">
              <div className="flex items-center gap-2">
                <Link2Off className="w-4 h-4 text-zinc-500" />
                <Label className="text-xs font-semibold">Buddy Disconnected</Label>
              </div>
              <Switch
                checked={editForm.buddy_disconnected}
                onCheckedChange={(v) => setEditForm({ ...editForm, buddy_disconnected: v })}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Audit Reason</Label>
              <Input
                placeholder="e.g. Promoted to Level 2 after hitting 200 vouchers"
                value={editForm.reason}
                onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingProfile(null)}>Cancel</Button>
            <Button onClick={handleSaveOverride} disabled={isSubmitting} className="bg-zinc-900 text-white">
              {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===================================================================== */}
      {/* MODAL 3: EXECUTIVE REPORT CARD (VISUAL + CHART + TABULAR)             */}
      {/* ===================================================================== */}
      <Dialog open={!!reportProfile} onOpenChange={(o) => !o && setReportProfile(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          {reportProfile && (
            <>
              <DialogHeader className="border-b border-zinc-100 pb-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <DialogTitle className="text-lg font-bold flex items-center gap-2">
                      <Award className="w-5 h-5 text-indigo-600" />
                      {getMemberName(reportProfile)} — Performance Report Card
                    </DialogTitle>
                    <DialogDescription className="text-xs mt-1 flex items-center gap-3">
                      <span className="flex items-center gap-1">
                        <CalendarDays className="w-3.5 h-3.5" /> Joined:{" "}
                        {format(new Date(reportProfile.joining_date), "dd MMM yyyy")}
                      </span>
                      <span>•</span>
                      <span>
                        Active Window: {format(reportProfile.window.start, "dd MMM")} –{" "}
                        {format(reportProfile.window.end, "dd MMM yyyy")}
                      </span>
                    </DialogDescription>
                  </div>
                  <Badge
                    variant="outline"
                    className={`text-xs font-bold ${LEVEL_LABELS[reportProfile.current_level]?.color}`}
                  >
                    {LEVEL_LABELS[reportProfile.current_level]?.label}
                  </Badge>
                </div>
              </DialogHeader>

              {/* KPI CARDS */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-4">
                <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200">
                  <p className="text-[10px] font-bold uppercase text-zinc-400">Paid Vouchers</p>
                  <p className="text-2xl font-black text-zinc-900 mt-1">{reportProfile.paidCount}</p>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-100">
                  <p className="text-[10px] font-bold uppercase text-indigo-500">Applied Rate</p>
                  <p className="text-2xl font-black text-indigo-700 mt-1">
                    ₹{reportProfile.evaluation.appliedRate}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-100">
                  <p className="text-[10px] font-bold uppercase text-emerald-600">Self Incentive</p>
                  <p className="text-2xl font-black text-emerald-700 mt-1">
                    ₹{reportProfile.evaluation.selfIncentive.toLocaleString("en-IN")}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-100">
                  <p className="text-[10px] font-bold uppercase text-amber-600">Buddy Bonus</p>
                  <p className="text-2xl font-black text-amber-700 mt-1">
                    ₹{reportProfile.buddyBonusEarned.toLocaleString("en-IN")}
                  </p>
                </div>
              </div>

              {/* 6-MONTH VISUAL BAR CHART */}
              <div className="p-4 rounded-xl border border-zinc-200 bg-white space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                    6-Month Paid Voucher Trend
                  </h4>
                  <span className="text-[10px] text-zinc-400">
                    Target Threshold: {config.l1_min_vouchers} vouchers
                  </span>
                </div>
                <div className="h-36 flex items-end justify-between gap-3 pt-4 px-2">
                  {reportChartData.map((m) => {
                    const heightPct = Math.max(4, Math.round((m.count / maxChartCount) * 100));
                    const hitTarget = m.count >= config.l1_min_vouchers;
                    return (
                      <div key={m.label} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                        <span className="text-[10px] font-bold text-zinc-700">{m.count}</span>
                        <div className="w-full max-w-[44px] bg-zinc-100 rounded-t-md h-full flex items-end overflow-hidden">
                          <div
                            className={`w-full rounded-t-md transition-all ${
                              hitTarget ? "bg-emerald-500" : "bg-indigo-400"
                            }`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-medium text-zinc-500">{m.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* TABULAR BREAKDOWN OF PAID DISTRIBUTIONS */}
              <div className="mt-4 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-600">
                  Paid Distributions in Active Window ({reportProfile.windowDists.length})
                </h4>
                <div className="border border-zinc-200 rounded-xl overflow-hidden">
                  <Table>
                    <TableHeader className="bg-zinc-50">
                      <TableRow>
                        <TableHead className="text-[10px] uppercase">Payment Date</TableHead>
                        <TableHead className="text-[10px] uppercase">Distributor</TableHead>
                        <TableHead className="text-[10px] uppercase text-center">Qty</TableHead>
                        <TableHead className="text-[10px] uppercase text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reportProfile.windowDists.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center py-6 text-xs text-zinc-400">
                            No fully paid voucher distributions in this window yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        reportProfile.windowDists.map((d: any) => (
                          <TableRow key={d.id}>
                            <TableCell className="text-xs font-mono text-zinc-600">
                              {format(new Date(d.payment_received_at), "dd MMM yyyy")}
                            </TableCell>
                            <TableCell className="text-xs font-semibold text-zinc-800">
                              {d.voucher_distributors?.distributor_name || "Direct"}
                            </TableCell>
                            <TableCell className="text-xs font-bold text-center">{d.quantity}</TableCell>
                            <TableCell className="text-xs font-mono text-right">
                              ₹{Number(d.total_amount || 0).toLocaleString("en-IN")}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}