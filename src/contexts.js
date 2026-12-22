import { createContext, useContext } from 'react';

export const AuthCtx = createContext(null);   // { user, setUser, signOut }  user is null when browsing signed out
export const NavCtx = createContext(null);    // see lib/nav.js
export const ToastCtx = createContext(null);  // showToast(message)
export const ListCtx = createContext(null);   // see lib/shoppingList.js

export const useAuth = () => useContext(AuthCtx);
export const useNav = () => useContext(NavCtx);
export const useToast = () => useContext(ToastCtx);
export const useList = () => useContext(ListCtx);
