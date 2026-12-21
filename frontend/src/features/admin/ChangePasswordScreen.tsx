/**
 * « Choisissez votre mot de passe » (nouvel employé, 20 décembre 2026). Tant que le mot de passe provisoire
 * n'est pas changé, le serveur refuse toutes les routes de l'ERP (EnsurePasswordChanged) : cet écran remplace l'ERP.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { useId, useState, type FormEvent } from 'react'
import { Logo } from '@/components/common/Logo'
import { Seo } from '@/components/common/Seo'
import { Button } from '@/components/ui/button'
import { ME_KEY } from '@/features/auth/hooks'
import { http, type ValidationErrorBody } from '@/lib/http'
import type { User } from '@/types/api'
import { AdminField, AdminInput, Feedback } from './components/ui'

type Fields = 'current_password' | 'password' | 'password_confirmation'

/** Mêmes règles que le serveur : 10 caractères au moins, des lettres et des chiffres */
export function passwordProblem(password: string, confirmation: string): Partial<Record<Fields, string>> {
  const errors: Partial<Record<Fields, string>> = {}
  if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) errors.password = '10 caractères au moins, avec des lettres et des chiffres.'
  else if (password !== confirmation) errors.password_confirmation = 'Les deux mots de passe ne sont pas identiques.'
  return errors
}

export function ChangePasswordScreen({ user, onLogout }: { user: User; onLogout: () => void }) {
  const qc = useQueryClient()
  const p = useId()
  const [values, setValues] = useState<Record<Fields, string>>({ current_password: '', password: '', password_confirmation: '' })
  const [errors, setErrors] = useState<Partial<Record<Fields, string>>>({})
  const save = useMutation({
    mutationFn: async (v: Record<Fields, string>) => (await http.put<{ data: User }>('/auth/password', v)).data.data,
    onSuccess: (me) => qc.setQueryData(ME_KEY, me),
  })

  async function submit(e: FormEvent) {
    e.preventDefault()
    const local = passwordProblem(values.password, values.password_confirmation)
    if (!values.current_password) local.current_password = 'Recopiez le mot de passe provisoire reçu.'
    setErrors(local)
    if (Object.keys(local).length) return focusFirst(local)
    try {
      await save.mutateAsync(values)
    } catch (err) {
      if (axios.isAxiosError<ValidationErrorBody>(err) && err.response?.data.errors) {
        const server = Object.fromEntries(Object.entries(err.response.data.errors).map(([k, v]) => [k, v[0]])) as Partial<Record<Fields, string>>
        setErrors(server)
        focusFirst(server)
      }
    }
  }

  // Le focus va au premier champ en erreur (clavier, lecteur d'écran), pas sur le bouton
  const focusFirst = (e: Partial<Record<Fields, string>>) => {
    const first = (['current_password', 'password', 'password_confirmation'] as const).find((k) => e[k])
    if (first) document.getElementById(`${p}-${first}`)?.focus()
  }

  const field = (k: Fields, label: string, autoComplete: string) => (
    <AdminField label={label} htmlFor={`${p}-${k}`} error={errors[k]}>
      <AdminInput id={`${p}-${k}`} type="password" autoComplete={autoComplete} value={values[k]} aria-invalid={Boolean(errors[k])}
        onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))} />
    </AdminField>
  )

  return (
    <div className="erp-light flex min-h-screen items-center justify-center bg-erp-bg p-4 text-ink [color-scheme:light]">
      <Seo title="ERP — Choisissez votre mot de passe" />
      <form onSubmit={submit} noValidate className="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-erp-line bg-white p-6">
        <Logo variant="icon" />
        <h1 className="font-display text-2xl font-semibold">Bienvenue {user.first_name}</h1>
        <p className="text-sm text-erp-muted">Avant d’entrer dans l’ERP, remplacez le mot de passe provisoire par le vôtre. Personne d’autre ne le connaîtra.</p>
        {field('current_password', 'Mot de passe provisoire', 'current-password')}
        {field('password', 'Nouveau mot de passe', 'new-password')}
        {field('password_confirmation', 'Nouveau mot de passe, encore une fois', 'new-password')}
        {save.isError && Object.keys(errors).length === 0 && <Feedback kind="error">Le mot de passe n’a pas pu être changé. Réessayez.</Feedback>}
        <Button type="submit" variant="erpPrimary" disabled={save.isPending}>{save.isPending ? 'Enregistrement…' : 'Enregistrer et entrer dans l’ERP'}</Button>
        <button type="button" onClick={onLogout} className="self-start text-sm text-erp-muted underline">Se déconnecter</button>
      </form>
    </div>
  )
}
