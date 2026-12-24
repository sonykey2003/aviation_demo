import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { login } from "../api/endpoints";
import { ErrorBanner } from "../components/common/ErrorBanner";
import { useAuth } from "../state/AuthContext";

export function LoginPage() {
  const { login: authLogin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [memberId, setMemberId] = useState("SM10000001");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<{ message: string; traceId?: string } | null>(null);

  const returnTo = new URLSearchParams(location.search).get("returnTo") ?? "/straitsmiles/dashboard";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      const response = await login(memberId, password);
      authLogin(response.token, response.member);
      navigate(returnTo);
    } catch (err) {
      setError({ message: (err as Error).message, traceId: (err as any).traceId });
    }
  };

  return (
    <div className="container" style={{ padding: "24px 0", maxWidth: 480 }}>
      <h1>StraitsMiles login</h1>
      {error ? <ErrorBanner message={error.message} traceId={error.traceId} /> : null}
      <form onSubmit={submit} style={{ display: "grid", gap: 12 }}>
        <label>
          Member ID
          <input value={memberId} onChange={(event) => setMemberId(event.target.value.toUpperCase())} />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <button className="btn btn-primary" type="submit">
          Log in
        </button>
      </form>
    </div>
  );
}
