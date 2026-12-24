"use client";
import { logoutAction } from "@/app/login/actions";
export default function LogoutButton() { return <form action={logoutAction}><button className="logout-button" type="submit">تسجيل الخروج</button></form>; }
