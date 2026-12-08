"use client";

import { useLingui } from "@lingui/react/macro";
import type { Dispatch } from "react";
import { walkStyleOf } from "@/lib/walk-style";
import type { DraftAction, RouteDraft, TextField } from "@/lib/admin/route-draft";
import { RubyEditor } from "./RubyEditor";
import { Check, Field, inputClass, MultilingualField } from "./fields";
import { MunicipalitiesField } from "./MunicipalitiesField";

/** A course's name, reading, municipalities, form and test switch: the 概要 tab's first group and the new-course setup's first step. */
export function CourseBasicFields({ draft, dispatch, invalidName, invalidMunicipalities }: { draft: RouteDraft; dispatch: Dispatch<DraftAction>; invalidName: boolean; invalidMunicipalities: boolean }) {
  const { t } = useLingui();
  const text = (field: TextField) => (value: string) => dispatch({ type: "text", field, value });
  return (
    <>
      <MultilingualField id="route-name" field="name" translations={draft.translations} onTranslations={(v) => dispatch({ type: "translations", value: v })} label={t`コース名`} ja={draft.nameJa} en={draft.nameEn} onJa={text("nameJa")} onEn={text("nameEn")} required invalid={invalidName} />
      <Field label={t`コース名のふりがな（読み）`} htmlFor="ruby-0" hint={t`入力した漢字の上にふりがなが小さく表示されます（ひらがな）。`}>
        <RubyEditor name={draft.nameJa} value={draft.nameKana} onChange={text("nameKana")} />
      </Field>
      {invalidName ? <p role="alert" className="text-base font-bold text-danger">{t`日本語のコース名を入力してください。`}</p> : null}
      <div className="grid gap-4 @2xl:grid-cols-2">
        <MunicipalitiesField id="route-muni" invalid={invalidMunicipalities} value={draft.municipalities} onChange={(value) => dispatch({ type: "municipalities", value })} />
        <Field label={t`コース形式`} htmlFor="route-walk-style" hint={t`スタート・ゴールの表示が変わります。`}>
          <select id="route-walk-style" value={draft.walkStyle ?? ""} onChange={(e) => dispatch({ type: "walkStyle", value: walkStyleOf(e.target.value) })} className={inputClass}>
            <option value="">{t`未選択`}</option>
            <option value="one_way">{t`片道（別地点がゴール）`}</option>
            <option value="loop">{t`周回（出発地点に戻る）`}</option>
            <option value="out_and_back">{t`往復（同じルートを戻る）`}</option>
          </select>
        </Field>
      </div>
      {/* A test course on the live site: visitors never see it or its places; admins see, walk and stamp it. */}
      <Check id="route-admin-only" checked={draft.adminOnly} onChange={(value) => dispatch({ type: "adminOnly", value })}>
        {t`管理者だけに表示`}
      </Check>
    </>
  );
}
