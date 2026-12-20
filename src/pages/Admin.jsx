import React, { useEffect, useRef, useState } from "react";
import { apiFetch } from "../utils/api";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useCms } from "../context/CmsContext";
import { useLogos } from "../context/ThemeContext";
import {
  RiDashboardLine,
  RiFolder2Line,
  RiTeamLine,
  RiBarChartBoxLine,
  RiSettings4Line,
  RiAddLine,
  RiEditLine,
  RiDeleteBin6Line,
  RiArrowLeftLine,
  RiDownload2Line,
  RiUpload2Line,
  RiRefreshLine,
  RiCheckLine,
  RiImageAddLine,
  RiEyeLine,
  RiCloseLine,
  RiVipCrownLine,
  RiExternalLinkLine,
  RiPriceTag3Line,
  RiGiftLine,
  RiLockPasswordLine,
  RiShieldUserLine,
  RiArrowUpLine,
  RiArrowDownLine,
  RiArrowRightLine
} from "react-icons/ri";
import PricingEditor from "../components/admin/PricingEditor";
import ChangePasswordForm from "../components/admin/ChangePasswordForm";
import AdminUsers from "../components/admin/AdminUsers";
import OfferManager from "../components/admin/OfferManager";
import { adminApi, clearAdminSession, readAdminProfile, saveAdminSession } from "../utils/adminApi";
import "../styles/admin.scss";

// Long modal forms are split into short steps (no scrolling). Each step lists its required fields.
const PROJECT_STEPS = [
  { label: "Basics", required: ["title"] },
  { label: "Image & link", required: [] },
  { label: "Details", required: ["description"] },
];

const TEAM_STEPS = [
  { label: "Profile", required: ["name", "role"] },
  { label: "Photo & bio", required: ["bio"] },
  { label: "Links", required: [] },
];

// Step state for one stepped form. Moving forward checks the fields on screen first (the browser
// marks any that are missing); checkAll covers the steps that are not on screen when saving.
const useFormSteps = (steps) => {
  const [step, setStep] = useState(0);
  const formRef = useRef(null);
  const last = steps.length - 1;
  const goTo = (target) => {
    if (target > step && !formRef.current?.reportValidity()) return;
    setStep(Math.max(0, Math.min(target, last)));
  };
  const checkAll = (values) => {
    const missing = steps.findIndex((s) => s.required.some((key) => !String(values[key] || "").trim()));
    if (missing === -1) return true;
    setStep(missing);
    setTimeout(() => formRef.current?.reportValidity(), 0);
    return false;
  };
  return { step, setStep, last, formRef, goTo, checkAll };
};

const StepNav = ({ steps, flow }) => (
  <ol className="form-steps" aria-label="Form steps">
    {steps.map((step, i) => (
      <li key={step.label} className={i === flow.step ? "is-current" : undefined}>
        <button
          type="button"
          className={`form-step ${i === flow.step ? "is-current" : ""} ${i < flow.step ? "is-done" : ""}`}
          aria-current={i === flow.step ? "step" : undefined}
          onClick={() => flow.goTo(i)}
        >
          <span className="form-step__num">{i < flow.step ? <RiCheckLine /> : i + 1}</span>
          <span className="form-step__label">{step.label}</span>
        </button>
      </li>
    ))}
  </ol>
);

const StepBody = ({ step, children }) => (
  <AnimatePresence mode="wait" initial={false}>
    <motion.div
      key={step}
      className="form-step-body"
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -24 }}
      transition={{ duration: 0.22 }}
    >
      {children}
    </motion.div>
  </AnimatePresence>
);

// Back / Next, plus Save on every step while editing so a small change needs no Next, Next.
const StepActions = ({ flow, editing, onCancel, submitLabel }) => (
  <div className="modal-form-actions modal-form-actions--steps">
    {flow.step === 0 ? (
      <button type="button" onClick={onCancel} className="btn-secondary">
        Cancel
      </button>
    ) : (
      <button type="button" onClick={() => flow.goTo(flow.step - 1)} className="btn-secondary">
        <RiArrowLeftLine /> Back
      </button>
    )}
    <span className="form-steps-count">Step {flow.step + 1} of {flow.last + 1}</span>
    {/* Separate keys: React must never reuse the Next button as a submit button, or the
        click that opens the last step would also submit the form. */}
    <div className="modal-form-actions__end">
      {editing && flow.step < flow.last && (
        <button key="save" type="submit" className="btn-secondary">
          <RiCheckLine /> Save changes
        </button>
      )}
      {flow.step < flow.last ? (
        <button key="next" type="button" onClick={() => flow.goTo(flow.step + 1)} className="btn-primary">
          Next <RiArrowRightLine />
        </button>
      ) : (
        <button key="submit" type="submit" className="btn-primary">
          <RiCheckLine /> {submitLabel}
        </button>
      )}
    </div>
  </div>
);

const Admin = () => {
  const logos = useLogos();
  const {
    portfolioProjects,
    teamMembers,
    stats,
    companyInfo,
    saveCompanyInfo,
    services,
    pricing,
    pricingReady,
    savePricing,
    addProject,
    updateProject,
    reorderProjects,
    deleteProject,
    addTeamMember,
    updateTeamMember,
    deleteTeamMember,
    updateStat,
    resetToDefaults,
    exportData,
    importData,
  } = useCms();

  const [activeTab, setActiveTab] = useState("portfolio");
  const [toastMessage, setToastMessage] = useState(null);

  // Email + Password Authentication via MongoDB Backend
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return !!sessionStorage.getItem("pdc_admin_token");
  });
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // The signed-in account: { id, email, name, role: "superadmin" | "admin", mustChangePassword }
  const [me, setMe] = useState(() => readAdminProfile());
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  // Forgot password flow
  const [isForgotOpen, setIsForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotError, setForgotError] = useState("");
  const [forgotSuccess, setForgotSuccess] = useState("");
  const [isSendingForgot, setIsSendingForgot] = useState(false);

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setIsSendingForgot(true);
    setForgotError("");
    setForgotSuccess("");

    try {
      const res = await apiFetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setForgotSuccess(data.message || "A temporary password has been sent to your email inbox.");
      } else {
        setForgotError(data.error || "Failed to process password reset.");
      }
    } catch {
      setForgotError("Cannot connect to server. Make sure the backend is running.");
    } finally {
      setIsSendingForgot(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setIsLoggingIn(true);
    setAuthError("");

    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        saveAdminSession(data.token, data.admin);
        setMe(data.admin);
        setIsAuthenticated(true);
        setAuthError("");
        setLoginPassword("");
        if (!data.admin?.mustChangePassword) showToast(`Welcome back, ${data.admin?.name || data.admin?.email || "Admin"}!`);
      } else {
        setAuthError(data.error || "Invalid email or password.");
      }
    } catch {
      setAuthError("Cannot connect to server. Make sure the backend is running.");
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    clearAdminSession();
    setMe(null);
    setIsAuthenticated(false);
  };

  // Refresh the account on load: role, whether a new password is still needed, and whether the
  // session is still valid (removed account, password changed elsewhere).
  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let alive = true;
    adminApi("/auth/me").then((r) => {
      if (!alive) return;
      if (r.ok) {
        setMe(r.data.admin);
        saveAdminSession(null, r.data.admin);
      } else if (r.status === 401 || r.status === 403) {
        clearAdminSession();
        setMe(null);
        setIsAuthenticated(false);
        setAuthError(r.error || "Please log in again.");
      }
    });
    return () => {
      alive = false;
    };
  }, [isAuthenticated]);

  // Portfolio Modal State
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const projectFlow = useFormSteps(PROJECT_STEPS);
  const [isSavingOrder, setIsSavingOrder] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [projectForm, setProjectForm] = useState({
    title: "",
    subtitle: "",
    category: "Web Application",
    type: "MERN Web Application",
    description: "",
    image: "",
    client: "",
    year: "2024",
    tags: "React, Node.js, MongoDB",
    liveUrl: "",
    featured: true,
  });

  // Team Modal State
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const teamFlow = useFormSteps(TEAM_STEPS);
  const [editingMember, setEditingMember] = useState(null);
  const [teamForm, setTeamForm] = useState({
    name: "",
    role: "Founder & Creative Director",
    isFounder: true,
    bio: "",
    image: "",
    linkedin: "",
    twitter: "",
    github: "",
    email: "",
  });

  // Company info is edited as a draft (null = no edits) and only goes live once the server saves it.
  const [companyForm, setCompanyForm] = useState(null);
  const [companyErrors, setCompanyErrors] = useState([]);
  const [isSavingCompany, setIsSavingCompany] = useState(false);
  const company = companyForm ?? companyInfo;
  const editCompany = (patch) => {
    setCompanyErrors([]);
    setCompanyForm((prev) => ({ ...(prev ?? companyInfo), ...patch }));
  };
  const editSocial = (key, value) => {
    setCompanyErrors([]);
    setCompanyForm((prev) => {
      const base = prev ?? companyInfo;
      return { ...base, socials: { ...(base.socials || {}), [key]: value } };
    });
  };
  const discardCompany = () => {
    setCompanyForm(null);
    setCompanyErrors([]);
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleSaveCompany = async (e) => {
    e.preventDefault();
    if (!companyForm || isSavingCompany) return;
    setIsSavingCompany(true);
    const result = await saveCompanyInfo(companyForm);
    setIsSavingCompany(false);
    if (!result.ok) {
      setCompanyErrors(result.errors?.length ? result.errors : [result.error]);
      return;
    }
    setCompanyForm(null);
    showToast("Company information saved.");
  };

  // --- PROJECT ACTIONS ---
  const handleOpenNewProject = () => {
    setEditingProject(null);
    setProjectForm({
      title: "",
      subtitle: "",
      category: "Web Application",
      type: "MERN Web Application",
      description: "",
      image: "/assets/mockups/project-1400.webp",
      client: "",
      year: new Date().getFullYear().toString(),
      tags: "React, UI/UX, Scalable",
      liveUrl: "",
      featured: true,
    });
    projectFlow.setStep(0);
    setIsProjectModalOpen(true);
  };

  const handleOpenEditProject = (proj) => {
    setEditingProject(proj);
    setProjectForm({
      title: proj.title,
      subtitle: proj.subtitle || "",
      category: proj.category || "Web Application",
      type: proj.type || "",
      description: proj.description || "",
      image: proj.image || "",
      client: proj.client || "",
      year: proj.year || "2024",
      tags: Array.isArray(proj.tags) ? proj.tags.join(", ") : proj.tags || "",
      liveUrl: proj.liveUrl || "",
      featured: !!proj.featured,
    });
    projectFlow.setStep(0);
    setIsProjectModalOpen(true);
  };

  const handleSaveProject = (e) => {
    e.preventDefault();
    // Enter on an earlier step of a new project moves on instead of saving.
    if (!editingProject && projectFlow.step < projectFlow.last) {
      projectFlow.goTo(projectFlow.step + 1);
      return;
    }
    if (!projectFlow.checkAll(projectForm)) return;
    const formattedTags = projectForm.tags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const projectPayload = {
      ...projectForm,
      tags: formattedTags,
    };

    if (editingProject) {
      updateProject(editingProject.id, projectPayload);
      showToast("Project successfully updated!");
    } else {
      addProject(projectPayload);
      showToast("New project added to portfolio!");
    }

    setIsProjectModalOpen(false);
  };

  // Move a project to another position; the list order is the order on the website.
  // One save at a time, so the server never receives orders out of sequence.
  const moveProject = async (from, to) => {
    if (isSavingOrder || from === to || to < 0 || to >= portfolioProjects.length) return;
    const ids = portfolioProjects.map((p) => p.id);
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved);
    setIsSavingOrder(true);
    const result = await reorderProjects(ids);
    setIsSavingOrder(false);
    showToast(result.ok ? "Project order saved." : result.error);
  };

  const handleDeleteProject = (id, title) => {
    if (window.confirm(`Are you sure you want to delete "${title}"?`)) {
      deleteProject(id);
      showToast("Project deleted.");
    }
  };

  // --- TEAM ACTIONS ---
  const handleOpenNewTeamMember = () => {
    setEditingMember(null);
    setTeamForm({
      name: "",
      role: "Co-Founder & Technical Lead",
      isFounder: true,
      bio: "",
      image: "/assets/mockups/project-1400.webp",
      linkedin: "https://linkedin.com",
      twitter: "https://x.com",
      github: "https://github.com",
      email: "",
    });
    teamFlow.setStep(0);
    setIsTeamModalOpen(true);
  };

  const handleOpenEditTeamMember = (mem) => {
    setEditingMember(mem);
    setTeamForm({
      name: mem.name,
      role: mem.role,
      isFounder: !!mem.isFounder,
      bio: mem.bio,
      image: mem.image || "",
      linkedin: mem.linkedin || "",
      twitter: mem.twitter || "",
      github: mem.github || "",
      email: mem.email || "",
    });
    teamFlow.setStep(0);
    setIsTeamModalOpen(true);
  };

  const handleSaveTeamMember = (e) => {
    e.preventDefault();
    if (!editingMember && teamFlow.step < teamFlow.last) {
      teamFlow.goTo(teamFlow.step + 1);
      return;
    }
    if (!teamFlow.checkAll(teamForm)) return;
    if (editingMember) {
      updateTeamMember(editingMember.id, teamForm);
      showToast(`Team member "${teamForm.name}" updated!`);
    } else {
      addTeamMember(teamForm);
      showToast(`Added "${teamForm.name}" to team & leadership!`);
    }
    setIsTeamModalOpen(false);
  };

  const handleDeleteTeamMember = (id, name) => {
    if (window.confirm(`Are you sure you want to remove "${name}" from team leadership?`)) {
      deleteTeamMember(id);
      showToast("Member removed.");
    }
  };

  // Image Upload to Cloudinary API (with Local Base64 fallback)
  const handleImageFileChange = async (e, setFunction) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsUploadingImage(true);
    showToast("Uploading image to Cloudinary...");

    const token = sessionStorage.getItem("pdc_admin_token");
    const formData = new FormData();
    formData.append("image", file);

    try {
      const res = await apiFetch("/api/upload", {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.url) {
          setFunction((prev) => ({ ...prev, image: data.url }));
          showToast("Image stored on Cloudinary / CDN!");
          setIsUploadingImage(false);
          return;
        }
      }
    } catch {
      console.warn("Backend upload unreachable, fallback to local preview.");
    }

    // Fallback: Read as base64 data URL
    const reader = new FileReader();
    reader.onloadend = () => {
      setFunction((prev) => ({ ...prev, image: reader.result }));
      showToast("Image loaded (Local Mode).");
      setIsUploadingImage(false);
    };
    reader.readAsDataURL(file);
  };

  // Import JSON File
  const handleImportFile = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const res = importData(event.target.result);
        if (res.success) {
          showToast("Data successfully imported!");
        } else {
          alert("Failed to import data: " + res.error);
        }
      };
      reader.readAsText(file);
    }
  };

  // Render Authentication Gate if not logged in
  if (!isAuthenticated) {
    return (
      <div className="admin-lock-screen">
        <div className="lock-card glass-panel">
          {isForgotOpen ? (
            <>
              <div className="lock-header">
                <img src={logos.lockup} alt="MakeOnward logo" className="lock-logo" />
                <h2 className="lock-title">Reset Password</h2>
                <p className="lock-sub">Enter your administrator email to receive a temporary password.</p>
              </div>

              {forgotSuccess ? (
                <div className="lock-form">
                  <div
                    className="lock-success-msg"
                    style={{
                      fontSize: "0.85rem",
                      color: "#4ade80",
                      background: "rgba(74, 222, 128, 0.1)",
                      border: "1px solid rgba(74, 222, 128, 0.2)",
                      padding: "12px 14px",
                      borderRadius: "10px",
                      lineHeight: "1.5",
                      textAlign: "center"
                    }}
                  >
                    {forgotSuccess}
                  </div>
                  <p style={{ fontSize: "0.82rem", color: "var(--fg-3)", margin: "0.5rem 0 0", textAlign: "center" }}>
                    Please check your email inbox (and spam folder). Once received, sign in with your temporary credentials to choose a new password.
                  </p>
                  <button
                    type="button"
                    className="btn-primary lock-submit-btn"
                    onClick={() => {
                      setIsForgotOpen(false);
                      setForgotSuccess("");
                      setForgotError("");
                      setLoginEmail(forgotEmail);
                    }}
                  >
                    <span>RETURN TO SIGN IN</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleForgotPassword} className="lock-form">
                  <div className="form-group">
                    <label>Admin Email</label>
                    <input
                      type="email"
                      required
                      autoFocus
                      placeholder="admin@makeonward.com"
                      value={forgotEmail}
                      onChange={(e) => {
                        setForgotEmail(e.target.value);
                        setForgotError("");
                      }}
                    />
                  </div>

                  {forgotError && <div className="lock-error-msg">{forgotError}</div>}

                  <button type="submit" className="btn-primary lock-submit-btn" disabled={isSendingForgot}>
                    <span>{isSendingForgot ? "SENDING TO EMAIL..." : "SEND TEMPORARY PASSWORD"}</span>
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ width: "100%", justifyContent: "center", padding: "12px", marginTop: "0.25rem" }}
                    onClick={() => {
                      setIsForgotOpen(false);
                      setForgotError("");
                    }}
                  >
                    Back to Sign In
                  </button>
                </form>
              )}

              <div className="lock-footer">
                <Link to="/" className="back-link">
                  <RiArrowLeftLine /> Return to Public Website
                </Link>
              </div>
            </>
          ) : (
            <>
              <div className="lock-header">
                <img src={logos.lockup} alt="MakeOnward logo" className="lock-logo" />
                <h2 className="lock-title">CMS Studio Access</h2>
                <p className="lock-sub">Sign in with your administrator credentials to continue.</p>
              </div>

              <form onSubmit={handleLogin} className="lock-form">
                <div className="form-group">
                  <label>Admin Email</label>
                  <input
                    type="email"
                    required
                    autoFocus
                    placeholder="admin@makeonward.com"
                    value={loginEmail}
                    onChange={(e) => {
                      setLoginEmail(e.target.value);
                      setAuthError("");
                    }}
                  />
                </div>

                <div className="form-group">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <label style={{ margin: 0 }}>Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsForgotOpen(true);
                        setForgotEmail(loginEmail || "");
                        setForgotError("");
                        setForgotSuccess("");
                      }}
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--accent, #ff8a33)",
                        fontSize: "0.76rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        padding: 0,
                        textDecoration: "underline",
                        textUnderlineOffset: "3px"
                      }}
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="password-input-wrap">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      placeholder="Enter your admin password"
                      value={loginPassword}
                      onChange={(e) => {
                        setLoginPassword(e.target.value);
                        setAuthError("");
                      }}
                    />
                    <button
                      type="button"
                      className="toggle-password-btn"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                {authError && <div className="lock-error-msg">{authError}</div>}

                <button type="submit" className="btn-primary lock-submit-btn" disabled={isLoggingIn}>
                  <span>{isLoggingIn ? "AUTHENTICATING..." : "SIGN IN TO CMS"}</span>
                </button>
              </form>

              <div className="lock-footer">
                <Link to="/" className="back-link">
                  <RiArrowLeftLine /> Return to Public Website
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  if (me?.mustChangePassword) {
    return (
      <div className="admin-lock-screen">
        <div className="lock-card glass-panel">
          <div className="lock-header">
            <img src={logos.lockup} alt="MakeOnward logo" className="lock-logo" />
            <h2 className="lock-title">Set your own password</h2>
            <p className="lock-sub">
              You signed in as {me.email} with a temporary password. Choose your own password to continue.
            </p>
          </div>

          <div className="lock-form">
            <ChangePasswordForm
              currentLabel="Temporary password"
              submitLabel="SET PASSWORD & CONTINUE"
              autoFocus
              onDone={(admin) => {
                setMe(admin);
                showToast("Password set. Welcome to the CMS!");
              }}
            />
          </div>

          <div className="lock-footer">
            <button type="button" className="back-link" onClick={handleLogout}>
              <RiArrowLeftLine /> Log out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-page">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="admin-toast">
          <RiCheckLine /> {toastMessage}
        </div>
      )}

      {/* Admin Top Header */}
      <header className="admin-header">
        <div className="admin-header-container">
          <div className="header-left">
            <Link to="/" className="back-to-site-btn">
              <RiArrowLeftLine /> View Website
            </Link>
            <div className="admin-title-wrap">
              <img src={logos.mark} alt="MakeOnward logo" className="admin-logo" />
              <div className="admin-title-text">
                <h1>MakeOnward</h1>
                <span className="cms-badge">STUDIO CMS PANEL</span>
              </div>
            </div>
          </div>

          <div className="header-actions">
            {me && (
              <span className="admin-whoami" title={me.email}>
                <RiShieldUserLine /> <span className="admin-whoami__email">{me.name || me.email}</span>
                {me.role === "superadmin" && <b>Super admin</b>}
              </span>
            )}
            <button onClick={() => setIsPasswordModalOpen(true)} className="btn-action-outline" title="Change your password">
              <RiLockPasswordLine /> Change password
            </button>
            <button onClick={exportData} className="btn-action-outline" title="Export Backup">
              <RiDownload2Line /> Export JSON
            </button>

            <label className="btn-action-outline file-upload-label" title="Import Backup">
              <RiUpload2Line /> Import JSON
              <input type="file" accept=".json" onChange={handleImportFile} style={{ display: "none" }} />
            </label>

            <button
              onClick={() => {
                if (window.confirm("Reset all CMS data back to original defaults?")) {
                  resetToDefaults();
                  showToast("CMS reset to factory defaults.");
                }
              }}
              className="btn-action-outline danger"
              title="Reset Defaults"
            >
              <RiRefreshLine /> Reset
            </button>

            <button
              onClick={handleLogout}
              className="btn-action-outline logout-btn"
              title="Logout from CMS"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Admin Body Container */}
      <main className="admin-main">
        <div className="admin-container">
          {/* Quick Metrics Bar */}
          <div className="admin-stats-summary">
            <div className="summary-card">
              <span className="summary-icon"><RiFolder2Line /></span>
              <div>
                <span className="summary-label">Total Projects</span>
                <h3 className="summary-num">{portfolioProjects.length}</h3>
              </div>
            </div>

            <div className="summary-card">
              <span className="summary-icon"><RiTeamLine /></span>
              <div>
                <span className="summary-label">Founders & Team</span>
                <h3 className="summary-num">{teamMembers.length}</h3>
              </div>
            </div>

            <div className="summary-card">
              <span className="summary-icon"><RiBarChartBoxLine /></span>
              <div>
                <span className="summary-label">Delivered Projects</span>
                <h3 className="summary-num">{stats[0]?.number || "50+"}</h3>
              </div>
            </div>

            <div className="summary-card">
              <span className="summary-icon"><RiSettings4Line /></span>
              <div>
                <span className="summary-label">Client Satisfaction</span>
                <h3 className="summary-num">{stats[2]?.number || "95%"}</h3>
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="admin-tabs">
            <button
              className={`tab-btn ${activeTab === "portfolio" ? "active" : ""}`}
              onClick={() => setActiveTab("portfolio")}
            >
              <RiFolder2Line /> Portfolio Projects ({portfolioProjects.length})
            </button>
            <button
              className={`tab-btn ${activeTab === "team" ? "active" : ""}`}
              onClick={() => setActiveTab("team")}
            >
              <RiTeamLine /> Founders & Co-Founders ({teamMembers.length})
            </button>
            <button
              className={`tab-btn ${activeTab === "stats" ? "active" : ""}`}
              onClick={() => setActiveTab("stats")}
            >
              <RiBarChartBoxLine /> Studio Metrics & Stats
            </button>
            <button
              className={`tab-btn ${activeTab === "company" ? "active" : ""}`}
              onClick={() => setActiveTab("company")}
            >
              <RiSettings4Line /> Company Info & Socials
            </button>
            <button
              className={`tab-btn ${activeTab === "pricing" ? "active" : ""}`}
              onClick={() => setActiveTab("pricing")}
            >
              <RiPriceTag3Line /> Pricing & Plans
            </button>
            <button
              className={`tab-btn ${activeTab === "offer" ? "active" : ""}`}
              onClick={() => setActiveTab("offer")}
            >
              <RiGiftLine /> Christmas Offer
            </button>
            {me?.role === "superadmin" && (
              <button
                className={`tab-btn ${activeTab === "admins" ? "active" : ""}`}
                onClick={() => setActiveTab("admins")}
              >
                <RiShieldUserLine /> Admins
              </button>
            )}
          </div>

          {/* TAB 1: PORTFOLIO PROJECTS MANAGEMENT */}
          {activeTab === "portfolio" && (
            <div className="tab-content">
              <div className="tab-header">
                <div>
                  <h2 className="tab-title">Portfolio Projects</h2>
                  <p className="tab-subtitle">
                    Add, edit, and organize projects showcased on the homepage and portfolio grid. The order here is
                    the order on the website; new projects start at the top.
                  </p>
                </div>
                <button onClick={handleOpenNewProject} className="btn-primary">
                  <RiAddLine /> ADD NEW PROJECT
                </button>
              </div>

              <div className="admin-grid-cards">
                {portfolioProjects.map((project, index) => (
                  <motion.div key={project.id} layout transition={{ duration: 0.35 }} className="admin-card glass-panel">
                    <div className="card-thumb-wrap">
                      <img
                        src={project.image || "/assets/mockups/project-1400.webp"}
                        alt={project.title}
                        className="card-thumb"
                        onError={(e) => { e.target.src = "/assets/mockups/project-1400.webp"; }}
                      />
                      {project.featured && (
                        <span className="card-badge featured">Featured</span>
                      )}
                      <span className="card-badge category">{project.category}</span>
                    </div>

                    <div className="card-content">
                      <div className="card-title-row">
                        <h3 className="card-item-title">{project.title}</h3>
                        <span className="card-item-year">{project.year || "2024"}</span>
                      </div>
                      <p className="card-item-type">{project.type || project.category}</p>
                      <p className="card-item-desc">{project.description}</p>

                      {project.client && (
                        <p className="card-item-client">
                          <strong>Client:</strong> {project.client}
                        </p>
                      )}

                      <div className="card-tags-list">
                        {project.tags?.map((t, idx) => (
                          <span key={idx} className="admin-tag">{t}</span>
                        ))}
                      </div>
                    </div>

                    <div className="card-order-bar" role="group" aria-label={`Position of ${project.title}`}>
                      <label className="card-order-pos">
                        <span>Position</span>
                        <select
                          value={index}
                          onChange={(e) => moveProject(index, Number(e.target.value))}
                          disabled={isSavingOrder}
                        >
                          {portfolioProjects.map((p, i) => (
                            <option key={p.id} value={i}>{i + 1}</option>
                          ))}
                        </select>
                        <span>of {portfolioProjects.length}</span>
                      </label>
                      <div className="card-order-moves">
                        <button
                          type="button"
                          className="btn-order"
                          onClick={() => moveProject(index, index - 1)}
                          disabled={isSavingOrder || index === 0}
                          title="Move up"
                          aria-label={`Move ${project.title} up`}
                        >
                          <RiArrowUpLine />
                        </button>
                        <button
                          type="button"
                          className="btn-order"
                          onClick={() => moveProject(index, index + 1)}
                          disabled={isSavingOrder || index === portfolioProjects.length - 1}
                          title="Move down"
                          aria-label={`Move ${project.title} down`}
                        >
                          <RiArrowDownLine />
                        </button>
                      </div>
                    </div>

                    <div className="card-footer-actions">
                      <button
                        onClick={() => handleOpenEditProject(project)}
                        className="btn-card-action edit"
                        title="Edit Project"
                      >
                        <RiEditLine /> Edit
                      </button>
                      <button
                        onClick={() => handleDeleteProject(project.id, project.title)}
                        className="btn-card-action delete"
                        title="Delete Project"
                      >
                        <RiDeleteBin6Line /> Delete
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: FOUNDERS & TEAM MANAGEMENT */}
          {activeTab === "team" && (
            <div className="tab-content">
              <div className="tab-header">
                <div>
                  <h2 className="tab-title">Founders & Leadership Team</h2>
                  <p className="tab-subtitle">
                    Manage the founders, co-founders, and key leadership displayed in the About & Leadership section.
                  </p>
                </div>
                <button onClick={handleOpenNewTeamMember} className="btn-primary">
                  <RiAddLine /> ADD FOUNDER / MEMBER
                </button>
              </div>

              <div className="admin-team-grid">
                {teamMembers.map((member) => (
                  <div key={member.id} className="admin-member-card glass-panel">
                    <div className="member-avatar-wrap">
                      <img
                        src={member.image || "/assets/mockups/project-1400.webp"}
                        alt={member.name}
                        className="member-avatar"
                        onError={(e) => { e.target.src = "/assets/mockups/project-1400.webp"; }}
                      />
                      {member.isFounder && (
                        <span className={`member-badge founder ${member.role && member.role.toLowerCase().includes('co-founder') ? 'co-founder' : ''}`}>
                          <RiVipCrownLine />
                          {member.role && member.role.toLowerCase().includes('co-founder') ? 'Co-Founder' : 'Founder'}
                        </span>
                      )}
                    </div>

                    <div className="member-details">
                      <h3 className="member-name-heading">{member.name}</h3>
                      <p className="member-role-sub">{member.role}</p>
                      <p className="member-bio-text">{member.bio}</p>

                      <div className="member-social-links">
                        {member.linkedin && <a href={member.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>}
                        {member.twitter && <a href={member.twitter} target="_blank" rel="noreferrer">Twitter</a>}
                        {member.github && <a href={member.github} target="_blank" rel="noreferrer">GitHub</a>}
                        {member.email && <a href={`mailto:${member.email}`}>Email</a>}
                      </div>
                    </div>

                    <div className="member-actions">
                      <button
                        onClick={() => handleOpenEditTeamMember(member)}
                        className="btn-card-action edit"
                      >
                        <RiEditLine /> Edit
                      </button>
                      <button
                        onClick={() => handleDeleteTeamMember(member.id, member.name)}
                        className="btn-card-action delete"
                      >
                        <RiDeleteBin6Line /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: METRICS & STATS MANAGEMENT */}
          {activeTab === "stats" && (
            <div className="tab-content">
              <div className="tab-header">
                <div>
                  <h2 className="tab-title">Studio Metrics & Statistics</h2>
                  <p className="tab-subtitle">
                    Customize the 4 key figures displayed in the metallic stats strip.
                  </p>
                </div>
              </div>

              <div className="stats-editor-grid">
                {stats.map((stat, idx) => (
                  <div key={stat.id || idx} className="stat-editor-card glass-panel">
                    <div className="form-group">
                      <label>Metric Value (e.g. 50+, 95%, 5+)</label>
                      <input
                        type="text"
                        value={stat.number}
                        onChange={(e) => {
                          updateStat(stat.id, { number: e.target.value });
                          showToast("Metric updated!");
                        }}
                      />
                    </div>

                    <div className="form-group">
                      <label>Metric Label</label>
                      <input
                        type="text"
                        value={stat.label}
                        onChange={(e) => {
                          updateStat(stat.id, { label: e.target.value });
                          showToast("Metric label updated!");
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 6: ADMINS (super admin only) */}
          {activeTab === "admins" && me?.role === "superadmin" && (
            <div className="tab-content">
              <div className="tab-header">
                <div>
                  <h2 className="tab-title">Admins</h2>
                  <p className="tab-subtitle">
                    Add people who can sign in to this CMS. They get a temporary password and choose their own at first login.
                  </p>
                </div>
              </div>
              <AdminUsers me={me} showToast={showToast} />
            </div>
          )}

          {/* TAB 5: PRICING & PLANS (the /pricing page) */}
          {activeTab === "pricing" && (
            <div className="tab-content">
              <div className="tab-header">
                <div>
                  <h2 className="tab-title">Pricing & Plans</h2>
                  <p className="tab-subtitle">
                    Services, plans and prices on the Pricing page. Changes go live when you press Save.
                  </p>
                </div>
              </div>
              {pricingReady ? (
                <PricingEditor
                  key={pricing.updatedAt || "built-in"}
                  pricing={pricing}
                  services={services}
                  onSave={savePricing}
                  showToast={showToast}
                />
              ) : (
                <p className="tab-subtitle">Loading pricing…</p>
              )}
            </div>
          )}

          {/* TAB 7: CHRISTMAS OFFER */}
          {activeTab === "offer" && (
            <div className="tab-content">
              <div className="tab-header">
                <div>
                  <h2 className="tab-title">Christmas Offer</h2>
                  <p className="tab-subtitle">
                    The popup, snow and lights on the website. They disappear on their own when every spot is taken.
                  </p>
                </div>
              </div>
              <OfferManager showToast={showToast} />
            </div>
          )}

          {/* TAB 4: COMPANY INFO & SOCIALS */}
          {activeTab === "company" && (
            <div className="tab-content">
              <div className="tab-header">
                <div>
                  <h2 className="tab-title">Company Information & Socials</h2>
                  <p className="tab-subtitle">
                    Manage studio emails, address, and official social media profile links.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveCompany} className="company-editor-form glass-panel">
                <div className="form-row">
                  <div className="form-group">
                    <label>Studio Name</label>
                    <input
                      type="text"
                      value={company.name}
                      onChange={(e) => editCompany({ name: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Official Email</label>
                    <input
                      type="email"
                      value={company.email}
                      onChange={(e) => editCompany({ email: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Phone Number(s)</label>
                    <input
                      type="text"
                      value={company.phone || ""}
                      onChange={(e) => editCompany({ phone: e.target.value })}
                      placeholder="+91 96086 84177"
                    />
                  </div>
                  <div className="form-group">
                    <label>Website</label>
                    <input
                      type="text"
                      value={company.website || ""}
                      onChange={(e) => editCompany({ website: e.target.value })}
                      placeholder="makeonward.com"
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Tagline</label>
                    <input
                      type="text"
                      value={company.tagline || ""}
                      onChange={(e) => editCompany({ tagline: e.target.value })}
                      placeholder="Creative. Strategic. Impactful."
                    />
                  </div>
                  <div className="form-group">
                    <label>Address</label>
                    <input
                      type="text"
                      value={company.address || ""}
                      onChange={(e) => editCompany({ address: e.target.value })}
                      placeholder="Shown in the footer (leave empty to hide)"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Description (Studio Details)</label>
                  <textarea
                    rows="3"
                    value={company.description || ""}
                    onChange={(e) => editCompany({ description: e.target.value })}
                    placeholder="We help businesses turn ideas into premium digital experiences..."
                  ></textarea>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Services Lineup</label>
                    <input
                      type="text"
                      value={company.services || ""}
                      onChange={(e) => editCompany({ services: e.target.value })}
                      placeholder="Website Development • App Development • CRM • Social Media • SEO • Ads"
                    />
                  </div>
                  <div className="form-group">
                    <label>Digital Presence Tagline</label>
                    <input
                      type="text"
                      value={company.digitalPresence || ""}
                      onChange={(e) => editCompany({ digitalPresence: e.target.value })}
                      placeholder="Serving businesses through digital-first solutions"
                    />
                  </div>
                </div>

                <div className="socials-subhead">Official Social Profiles</div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Instagram URL</label>
                    <input
                      type="url"
                      value={company?.socials?.instagram || ""}
                      onChange={(e) =>
                        editSocial("instagram", e.target.value)
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label>LinkedIn URL</label>
                    <input
                      type="url"
                      value={company?.socials?.linkedin || ""}
                      onChange={(e) =>
                        editSocial("linkedin", e.target.value)
                      }
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Twitter / X URL</label>
                    <input
                      type="url"
                      value={company?.socials?.twitter || ""}
                      onChange={(e) =>
                        editSocial("twitter", e.target.value)
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label>Facebook URL</label>
                    <input
                      type="url"
                      value={company?.socials?.facebook || ""}
                      onChange={(e) =>
                        editSocial("facebook", e.target.value)
                      }
                    />
                  </div>
                </div>

                {companyErrors.length > 0 && (
                  <div className="company-errors" role="alert">
                    {companyErrors.map((err) => (
                      <p key={err}>{err}</p>
                    ))}
                  </div>
                )}

                <div className="company-save-row">
                  <button
                    type="submit"
                    className="btn-primary save-company-btn"
                    disabled={!companyForm || isSavingCompany}
                    aria-busy={isSavingCompany}
                  >
                    <RiCheckLine /> {isSavingCompany ? "SAVING…" : "SAVE COMPANY SETTINGS"}
                  </button>
                  {companyForm && (
                    <button type="button" className="company-discard-btn" onClick={discardCompany} disabled={isSavingCompany}>
                      Discard changes
                    </button>
                  )}
                  <span className={`company-save-status ${companyForm ? "is-dirty" : ""}`}>
                    {companyForm ? "Unsaved changes" : "Saved on the live site"}
                  </span>
                </div>
              </form>
            </div>
          )}
        </div>
      </main>

      {/* MODAL: ADD / EDIT PORTFOLIO PROJECT — three short steps instead of one long scrolling form */}
      {isProjectModalOpen && (
        <div className="admin-modal-overlay" onClick={() => setIsProjectModalOpen(false)}>
          <div className="admin-modal-dialog admin-modal-dialog--steps glass-panel" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setIsProjectModalOpen(false)} aria-label="Close">
              <RiCloseLine />
            </button>

            <h3 className="modal-form-title">
              {editingProject ? "Edit Portfolio Project" : "Add New Portfolio Project"}
            </h3>

            <StepNav steps={PROJECT_STEPS} flow={projectFlow} />

            <form ref={projectFlow.formRef} onSubmit={handleSaveProject} className="admin-form">
              <StepBody step={projectFlow.step}>
                {projectFlow.step === 0 && (
                  <>
                    <div className="form-row">
                      <div className="form-group">
                        <label>Project Title *</label>
                        <input
                          type="text"
                          required
                          autoFocus
                          placeholder="e.g. TechNova, UrbanNest"
                          value={projectForm.title}
                          onChange={(e) => setProjectForm({ ...projectForm, title: e.target.value })}
                        />
                      </div>

                      <div className="form-group">
                        <label>Category *</label>
                        <select
                          value={projectForm.category}
                          onChange={(e) => setProjectForm({ ...projectForm, category: e.target.value })}
                        >
                          <option value="Web Application">Web Application</option>
                          <option value="Web Development">Web Development</option>
                          <option value="E-commerce">E-commerce</option>
                          <option value="Branding">Branding</option>
                        </select>
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label>Type / Subtitle (e.g. MERN Web Application)</label>
                        <input
                          type="text"
                          placeholder="e.g. Headless WordPress / E-commerce Store"
                          value={projectForm.type}
                          onChange={(e) => setProjectForm({ ...projectForm, type: e.target.value })}
                        />
                      </div>

                      <div className="form-group">
                        <label>Client Name</label>
                        <input
                          type="text"
                          placeholder="e.g. TechNova Systems"
                          value={projectForm.client}
                          onChange={(e) => setProjectForm({ ...projectForm, client: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label>Year</label>
                        <input
                          type="text"
                          placeholder="2024"
                          value={projectForm.year}
                          onChange={(e) => setProjectForm({ ...projectForm, year: e.target.value })}
                        />
                      </div>
                    </div>
                  </>
                )}

                {projectFlow.step === 1 && (
                  <>
                    <div className="form-group">
                      <label>Live URL</label>
                      <input
                        type="url"
                        placeholder="https://example.com"
                        value={projectForm.liveUrl}
                        onChange={(e) => setProjectForm({ ...projectForm, liveUrl: e.target.value })}
                      />
                    </div>

                    {/* Image Input & Upload */}
                    <div className="form-group">
                      <label>Project Image URL or Upload File</label>
                      <div className="image-input-dual">
                        <input
                          type="text"
                          placeholder="https://…"
                          value={projectForm.image}
                          onChange={(e) => setProjectForm({ ...projectForm, image: e.target.value })}
                        />
                        <label className="upload-file-btn">
                          <RiImageAddLine /> Choose File
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleImageFileChange(e, setProjectForm)}
                            style={{ display: "none" }}
                          />
                        </label>
                      </div>
                      {projectForm.image && (
                        <div className="image-preview-box wide">
                          <img src={projectForm.image} alt="Preview" />
                        </div>
                      )}
                    </div>
                  </>
                )}

                {projectFlow.step === 2 && (
                  <>
                    <div className="form-group">
                      <label>Project Description *</label>
                      <textarea
                        rows="5"
                        required
                        placeholder="Short one or two line summary of the project and deliverables..."
                        value={projectForm.description}
                        onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
                      ></textarea>
                    </div>

                    <div className="form-group">
                      <label>Tags (Comma separated)</label>
                      <input
                        type="text"
                        placeholder="React, Next.js, UI/UX, Scalable"
                        value={projectForm.tags}
                        onChange={(e) => setProjectForm({ ...projectForm, tags: e.target.value })}
                      />
                    </div>

                    <div className="form-checkbox-group">
                      <label>
                        <input
                          type="checkbox"
                          checked={projectForm.featured}
                          onChange={(e) => setProjectForm({ ...projectForm, featured: e.target.checked })}
                        />
                        Feature on Homepage
                      </label>
                    </div>
                  </>
                )}
              </StepBody>

              <StepActions
                flow={projectFlow}
                editing={!!editingProject}
                onCancel={() => setIsProjectModalOpen(false)}
                submitLabel={editingProject ? "Update Project" : "Add Project"}
              />
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT FOUNDER & TEAM MEMBER — three short steps instead of one long scrolling form */}
      {isTeamModalOpen && (
        <div className="admin-modal-overlay" onClick={() => setIsTeamModalOpen(false)}>
          <div className="admin-modal-dialog admin-modal-dialog--steps glass-panel" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setIsTeamModalOpen(false)} aria-label="Close">
              <RiCloseLine />
            </button>

            <h3 className="modal-form-title">
              {editingMember ? "Edit Founder / Team Member" : "Add Founder / Team Member"}
            </h3>

            <StepNav steps={TEAM_STEPS} flow={teamFlow} />

            <form ref={teamFlow.formRef} onSubmit={handleSaveTeamMember} className="admin-form">
              <StepBody step={teamFlow.step}>
                {teamFlow.step === 0 && (
                  <>
                    <div className="form-row">
                      <div className="form-group">
                        <label>Full Name *</label>
                        <input
                          type="text"
                          required
                          autoFocus
                          placeholder="e.g. Ashish, Vivek, Rishi"
                          value={teamForm.name}
                          onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
                        />
                      </div>

                      <div className="form-group">
                        <label>Role / Position *</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Founder & Creative Director, Co-Founder"
                          value={teamForm.role}
                          onChange={(e) => setTeamForm({ ...teamForm, role: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="form-checkbox-group">
                      <label>
                        <input
                          type="checkbox"
                          checked={teamForm.isFounder}
                          onChange={(e) => setTeamForm({ ...teamForm, isFounder: e.target.checked })}
                        />
                        Mark as Founder / Co-Founder
                      </label>
                    </div>
                  </>
                )}

                {teamFlow.step === 1 && (
                  <>
                    {/* Photo Input & Upload */}
                    <div className="form-group">
                      <label>Member Photo URL or Upload File</label>
                      <div className="image-input-dual">
                        <input
                          type="text"
                          placeholder="https://…"
                          value={teamForm.image}
                          onChange={(e) => setTeamForm({ ...teamForm, image: e.target.value })}
                        />
                        <label className="upload-file-btn">
                          <RiImageAddLine /> Choose File
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleImageFileChange(e, setTeamForm)}
                            style={{ display: "none" }}
                          />
                        </label>
                      </div>
                      {teamForm.image && (
                        <div className="image-preview-box round large">
                          <img src={teamForm.image} alt="Preview" />
                        </div>
                      )}
                    </div>

                    <div className="form-group">
                      <label>Bio / Background *</label>
                      <textarea
                        rows="4"
                        required
                        placeholder="Short statement of leadership background, skills and passion..."
                        value={teamForm.bio}
                        onChange={(e) => setTeamForm({ ...teamForm, bio: e.target.value })}
                      ></textarea>
                    </div>
                  </>
                )}

                {teamFlow.step === 2 && (
                  <>
                    <div className="form-row">
                      <div className="form-group">
                        <label>LinkedIn URL</label>
                        <input
                          type="url"
                          placeholder="https://linkedin.com/in/username"
                          value={teamForm.linkedin}
                          onChange={(e) => setTeamForm({ ...teamForm, linkedin: e.target.value })}
                        />
                      </div>

                      <div className="form-group">
                        <label>Twitter / X URL</label>
                        <input
                          type="url"
                          placeholder="https://x.com/username"
                          value={teamForm.twitter}
                          onChange={(e) => setTeamForm({ ...teamForm, twitter: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label>GitHub URL</label>
                        <input
                          type="url"
                          placeholder="https://github.com/username"
                          value={teamForm.github}
                          onChange={(e) => setTeamForm({ ...teamForm, github: e.target.value })}
                        />
                      </div>

                      <div className="form-group">
                        <label>Direct Email</label>
                        <input
                          type="email"
                          placeholder="name@makeonward.com"
                          value={teamForm.email}
                          onChange={(e) => setTeamForm({ ...teamForm, email: e.target.value })}
                        />
                      </div>
                    </div>
                  </>
                )}
              </StepBody>

              <StepActions
                flow={teamFlow}
                editing={!!editingMember}
                onCancel={() => setIsTeamModalOpen(false)}
                submitLabel={editingMember ? "Update Member" : "Add Member"}
              />
            </form>
          </div>
        </div>
      )}
      {/* Change password window */}
      {isPasswordModalOpen && (
        <div className="admin-modal-overlay" onClick={() => setIsPasswordModalOpen(false)}>
          <div className="admin-modal-dialog glass-panel pw-dialog" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setIsPasswordModalOpen(false)} aria-label="Close">
              <RiCloseLine />
            </button>
            <h3 className="modal-form-title">Change password</h3>
            <p className="pw-note">You stay signed in here; any other device where you are signed in will be signed out.</p>
            <ChangePasswordForm
              autoFocus
              onDone={(admin) => {
                setMe(admin);
                setIsPasswordModalOpen(false);
                showToast("Password updated.");
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default Admin;
