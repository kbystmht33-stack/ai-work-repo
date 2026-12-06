# listings/ から「スマホ用の公開キット」（kit/index.html）を作る。出品文を直したら、これを実行し直す
import re, html, json
def sec(md, name):
    m = re.search(r"^## "+re.escape(name)+r".*?\n(.*?)(?=^## |\Z)", md, re.S|re.M)
    return m.group(1).strip() if m else ""
def table(body):
    rows=[l for l in body.splitlines() if l.startswith("|") and not l.startswith("|---")][1:]
    return [[c.strip() for c in r.strip("|").split("|")] for r in rows]
def block(text, tag):
    m = re.search(r"^"+re.escape(tag)+r"\n(.*?)(?=^【|\Z)", text, re.S|re.M)
    return m.group(1).strip() if m else ""

L = [
 dict(no="2", key="research", img="2-research.png", price="[価格]", days="5", cat="ビジネス代行・アシスタント ＞ リサーチ・調査（無ければ 資料作成）"),
 dict(no="3", key="data", img="3-data.png", price="[価格]", days="3", cat="ビジネス代行・アシスタント ＞ データ入力・整理（無ければ 文字起こし）"),
 dict(no="5", key="small", img="5-small-automation.png", price="[価格]", days="5", cat="IT・プログラミング・開発 ＞ 業務効率化・自動化（無ければ Excel・スプレッドシート）"),
 dict(no="4", key="sales", img="4-sales.png", price="[価格]", days="7", cat="ビジネス代行・アシスタント ＞ 営業・セールス支援（無ければ 資料作成）",
      plan_note="プランを入れる欄があれば: ライト・スタンダード・プレミアムの3段（価格は非公開）"),
]
files={"2":"listings/2-research.md","3":"listings/3-data.md","4":"listings/4-sales.md","5":"listings/5-small-automation.md"}
out=[]
ORDER={'5':0,'3':1,'4':2,'2':3}
L.sort(key=lambda x: ORDER[x['no']])
for x in L:
    md=open(files[x["no"]]).read()
    t=sec(md,"タイトル")
    title=re.search(r"提供内容: (.*?)（ます）",t).group(1)+"ます"
    catch=re.search(r"キャッチコピー: (.*)",t).group(1).strip()
    catch_lead="\n".join(l for l in sec(md,"キャッチ").splitlines() if not l.startswith("「何を・何日で"))
    body=sec(md,"サービス内容")
    flow=block(body,"【ご購入の流れ】"); ng=block(body,"【対応しないこと】")
    body=re.sub(r"^【(ご購入の流れ|対応しないこと)】\n.*?(?=^【|\Z)","",body,flags=re.S|re.M).strip()
    body=body.replace("【各プランに含まれるもの】","【料金の目安】")
    content=catch_lead+"\n\n"+body
    own=sec(md,"購入にあたってのお願い")
    ask=own if own else ("購入前に、メッセージでご依頼の内容と（必要なら）ヒアリングの日程を決めてからご購入ください（納期に間に合わせるため）。" if not flow else flow)
    if not own: ask+="\n\n【対応しないこと】\n"+ng+"\n\n※ 納品物は AI を使って作成し、最後に人が確認してからお渡しします。"
    opts=table(sec(md,"有料オプション"))
    faq=re.findall(r"^Q\. (.*?)\nA\. (.*?)(?=\n\n|\Z)", sec(md,"よくある質問"), re.S|re.M)
    x.update(title=title,catch=catch,content=content,ask=ask,opts=opts,faq=faq)
    out.append(x)
json.dump(out,open("kit/kit.json","w"),ensure_ascii=False,indent=1)
for x in out: print(x["no"],len(x["title"]),x["title"],"|",len(x["catch"]),x["catch"],"| 内容",len(x["content"]),"字 | お願い",len(x["ask"]),"字 | opt",len(x["opts"]),"| faq",len(x["faq"]))

# ---- HTML ----
E=html.escape
ACC={"5":("#D95F1E","#FFB24D"),"2":("#2F5FC4","#7FA4F5"),"3":("#7446BF","#B597EE"),"4":("#C4344C","#F08A9B")}
NAME={"5":"小さな自動化","2":"リサーチ","3":"議事録・Excel","4":"営業の台本"}
def field(lid, n, label, hint, value, limit=None, raw=None):
    fid=f"f{lid}-{n}"
    cnt=f'<span class="cnt">{len(value)}字{("／"+limit) if limit else ""}</span>' if value else ""
    box = raw if raw is not None else f'<pre class="val" id="{fid}">{E(value)}</pre>'
    btn = f'<button class="copy" data-target="{fid}" type="button">コピー</button>' if raw is None and value else ""
    return f'''<li class="field"><div class="fhead"><label class="done"><input type="checkbox" id="c{fid}" data-key="c{fid}"><span>{E(label)}</span></label>{cnt}</div>
<p class="hint">{hint}</p>{box}{btn}</li>'''
secs=[];tabs=[]
for x in out:
    n=x["no"]; a,a2=ACC[n]; i=0; F=[]
    def add(*args, **kw):
        global i; i+=1; F.append(field(n,i,*args,**kw))
    add("サービス形式","「通常サービス」を選ぶ","通常サービス")
    add("カテゴリ","近いものを選ぶ（名前が少し違っても大丈夫）",x["cat"])
    add("タイトル","最後の「ます」まで入っています。アプリが「ます」を自動で付ける場合は、最後の「ます」を消す",x["title"],"25字")
    add("タイトル補足説明（キャッチコピー）","15〜30字",x["catch"],"30字")
    add("サービス画像","下の画像を長押し →「写真に保存」→ アプリで選ぶ",None,raw=f'<img class="shot" src="{x["img"]}" alt="出品{n}の画像（{NAME[n]}）" width="1220" height="1016">')
    add("サービス内容","全部まとめてコピーして貼る",x["content"])
    add("購入にあたってのお願い","全部まとめてコピーして貼る",x["ask"])
    add("価格","数字だけ入れる（円）"+("。"+x["plan_note"] if x.get("plan_note") else ""),x["price"])
    add("お届け日数","数字だけ入れる（日）",x["days"])
    rows="".join(f'<li><pre class="val" id="o{n}-{k}">{E(o[0])}</pre><span class="price">{E(o[1].replace("+","").replace("円",""))}円</span><button class="copy" data-target="o{n}-{k}" type="button">名前をコピー</button></li>' for k,o in enumerate(x["opts"]))
    add("有料オプション","1つずつ「追加」して、名前と金額を入れる",None,raw=f'<ul class="opts">{rows}</ul>')
    qa="".join(f'<li><p class="qlabel">質問</p><pre class="val" id="q{n}-{k}">{E(q)}</pre><button class="copy" data-target="q{n}-{k}" type="button">質問をコピー</button><p class="qlabel">回答</p><pre class="val" id="a{n}-{k}">{E(ans.strip())}</pre><button class="copy" data-target="a{n}-{k}" type="button">回答をコピー</button></li>' for k,(q,ans) in enumerate(x["faq"]))
    add("よくある質問","1つずつ「追加」して、質問と回答を入れる",None,raw=f'<ul class="faq">{qa}</ul>')
    tabs.append(f'<a href="#s{n}" class="tab" style="--acc:{a};--acc2:{a2}">出品{n}<small>{NAME[n]}</small></a>')
    secs.append(f'''<section id="s{n}" class="listing" style="--acc:{a};--acc2:{a2}">
<header class="lhead"><p class="eyebrow">出品{n}・{NAME[n]}{"（GAS の練習のあとに公開）" if n=="5" else "（保留）"}</p><h2>{E(x["title"])}</h2><p class="meta">{x["price"]}円・{x["days"]}日</p></header>
<ol class="fields">{"".join(F)}</ol>
<div class="gate"><p class="gate-t">「公開する」を押す前に</p><p>AI のチャットに「出品{n} 公開してよい？」と送ってください。本名や勤務先が入っていないか、一緒に最後の確認をします。公開は取り消せません。</p></div>
</section>''')
page=open("kit/template.html").read().replace("{{TABS}}","".join(tabs)).replace("{{SECTIONS}}","".join(secs))
open("kit/index.html","w").write(page); print("wrote kit/index.html", len(page))
