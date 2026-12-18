import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
export default function Related({ id }) {
  const [rows, set] = useState([]);
  useEffect(() => {
    api
      .get("/blog/product/" + id)
      .then((r) => set(r.data))
      .catch(() => {});
  }, [id]);
  return rows.length ? (
    <section>
      <h3>Про чай</h3>
      {rows.map((a) => (
        <p key={a.slug}>
          <Link to={"/blog/" + a.slug}>{a.title}</Link>
        </p>
      ))}
    </section>
  ) : null;
}
