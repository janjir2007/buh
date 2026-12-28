import Link from "next/link";

export default function NotFound() {
  return (
    <div className="fullscreen">
      <div className="state">
        <strong>Хуудас олдсонгүй.</strong>
        <Link className="btn" href="/results">
          Дүн оруулах руу буцах
        </Link>
      </div>
    </div>
  );
}
