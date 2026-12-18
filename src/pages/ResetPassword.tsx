import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { passwordProblem } from "@/lib/passwordCheck";
import { toast } from "sonner";

const ResetPassword = () => {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    // The link can carry an error (expired or already used) in the URL.
    const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
    const urlError = params.get("error_description") || params.get("error");
    if (urlError) {
      setLinkError(urlError.replace(/\+/g, " "));
      return;
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) setReady(true);
    });

    // The recovery session may already be set before this page subscribed.
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });

    // If nothing arrives, say so instead of spinning forever.
    const timer = window.setTimeout(() => {
      setLinkError((prev) => prev ?? "This reset link is invalid or has expired.");
    }, 8000);

    return () => {
      subscription.unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (ready) setLinkError(null);
  }, [ready]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) { toast.error("Passwords do not match"); return; }
    setLoading(true);
    const problem = await passwordProblem(password);
    if (problem) { setLoading(false); toast.error(problem); return; }
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Password updated successfully");
      navigate("/dashboard");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center justify-center">
          <img src="/logo.png" alt="BreachPay" className="h-12 drop-shadow-[0_0_20px_hsl(164_100%_45%/0.2)]" />
        </div>
        <div className="rounded-2xl border border-border bg-card p-8">
          <h2 className="mb-1 text-xl font-bold">Set New Password</h2>
          <p className="mb-6 text-sm text-muted-foreground">Enter your new password below</p>
          {linkError && !ready ? (
            <div className="space-y-4 py-2 text-center">
              <p className="text-sm text-muted-foreground">{linkError} Request a new link and use it within an hour.</p>
              <Button variant="outline" className="w-full rounded-xl" onClick={() => navigate("/login")}>
                Back to sign in
              </Button>
            </div>
          ) : !ready ? (
            <p className="text-sm text-muted-foreground text-center py-4">Verifying reset link…</p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium">New Password</label>
                <Input type="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} required className="rounded-xl" />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Confirm Password</label>
                <Input type="password" placeholder="••••••••" value={confirm} onChange={(e) => setConfirm(e.target.value)} required className="rounded-xl" />
              </div>
              <Button type="submit" disabled={loading} className="w-full rounded-xl">
                {loading ? "Updating…" : "Update Password"}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;
