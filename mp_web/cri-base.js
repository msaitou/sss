const { BaseExecuter } = require("./base-executer.js");
const { BaseWebDriverWrapper } = require("../base-webdriver-wrapper");
const { libUtil } = require("../lib/util.js");
const { Builder, By, until, Select } = require("selenium-webdriver");
const D = require("../com_cls/define").Def;
const mailOpe = require("../mp_mil/mail_operate");
const conf = require("config");

class CriBase extends BaseExecuter {
  code = D.CODE.CRI;
  missionList;
  constructor(retryCnt, siteInfo, aca, missionList, isMob, isHeadless) {
    super(retryCnt, siteInfo, aca, isMob, isHeadless);
    this.missionList = missionList;
    this.logger.debug(`${this.constructor.name} constructor`);
  }
  async exec(para) {
    let gmyCom = new CriCommon(para);
    let islogin = await gmyCom.login();
    if (islogin) {
      // cm系のミッションはまとめてやるため、ここでは1つ扱いのダミーミッションにする
      let cmMissionList = this.missionList.filter(
        (m) => m.main.indexOf("cm_") === 0
      );
      this.missionList = this.missionList.filter(
        (m) => m.main.indexOf("cm_") === -1
      );
      if (cmMissionList.length) {
        this.missionList.push({ main: D.MISSION.CM });
      }
      for (let i in this.missionList) {
        let mission = this.missionList[i];
        let execCls = null;
        switch (mission.main) {
          case D.MISSION.CM:
            execCls = new CriCm(para, cmMissionList);
            break;
          case D.MISSION.CLICK:
            execCls = new CriClick(para);
            break;
          case D.MISSION.CLICK_MOB:
            execCls = new CriClickMob(para);
            break;
          case D.MISSION.CRI_STAMP:
            execCls = new CriStamp(para);
            break;
          case D.MISSION.ANQ_CRI:
            execCls = new CriAnq(para);
            break;
          case D.MISSION.ANQ_PARK:
            execCls = new CriAnqPark(para);
            break;
          case D.MISSION.ANQ_HAPPY:
            execCls = new CriAnqHappy(para);
            break;
          case D.MISSION.TAP_25:
            execCls = new CriTap25(para);
            break;
          case D.MISSION.GAME_FURUFURU:
            execCls = new CriGameFurufuru(para);
            break;
          case D.MISSION.GAME_FURUFURU_SEARCH:
            execCls = new CriGameFurufuruSearch(para);
            break;
          case D.MISSION.GAME_COOK:
          case D.MISSION.GAME_EGG:
          case D.MISSION.GAME_TENKI:
          case D.MISSION.GAME_OTE:
            execCls = new CriGameContents(para, mission.main);
            break;
          // case D.MISSION.MOLL_OTSUKAI:
          // case D.MISSION.MOLL_COOK:
          // case D.MISSION.MOLL_FASHION:
          // case D.MISSION.MOLL_BUS:
          // case D.MISSION.MOLL_KOTAE:
          // case D.MISSION.MOLL_GEKIKARA:
          // case D.MISSION.MOLL_OTE:
          case D.MISSION.MOLL_SUPPA:
            execCls = new CriPointMoll(para, mission.main);
            break;
        }
        if (execCls) {
          this.writeLogMissionStart(mission.main);
          await this.updateMissionQueStart(mission);
          let res = await execCls.do();
          this.writeLogMissionEnd(mission.main, res);
          if (mission.main != D.MISSION.CM) {
            await this.updateMissionQue(mission, res, this.code);
          }
        }
      }
      // ポイント数取得し保持
      await this.saveNowPoint();
    }
  }
  async saveNowPoint() {
    let startPage = "https://www.chobirich.com/";
    await this.openUrl(startPage); // 操作ページ表示
    await this.driver.sleep(1000);
    const getUsePointFunc = async () => {
      let exchangePage =
        "https://www.chobirich.com/mypage/point_details/koukan";
      let p = "0";
      await this.driver.get(exchangePage);
      let sele = ["div.PointDetailsItem__pt.PointDetailsItem__pt--minus"];
      if (await this.isExistEle(sele[0], true, 2000)) {
        let els = await this.getEles(sele[0], 2000);
        p = await els[0].getText();
        p = p.split("\n").join("").trim();
      }
      return p;
    };
    // let sele = ["p.g-navi__user__pt"];
    let sele = ["a[href='/mypage/point_details']>p.text-default"];
    // if (this.isMob) sele[0] = "p.HeaderNav__userPt";
    if (await this.isExistEle(sele[0], true, 2000)) {
      let ele = await this.getEle(sele[0], 2000);
      let nakedNum = await ele.getText();
      nakedNum.split("\n").join("");
      this.logger.info("now point total:" + nakedNum);
      await this.pointSummary(this.code, nakedNum.trim(), getUsePointFunc);
    }
  }
}
class CriMissonSupper extends BaseWebDriverWrapper {
  code = D.CODE.CRI;
  para;
  constructor(para) {
    super(para.isMob);
    this.para = para;
    this.setDriver(this.para.driver);
    // this.logger.debug(`${this.constructor.name} constructor`);
  }
  async hideOverlay() {
    let seleOver = [
      "#gn_interstitial_close_icon",
      "#pfx_interstitial_close",
      "div.overlay-item a.button-close",
      "#gn_ydn_interstitial_btn",
      "div.close",
      "#close",
      "#interClose",
    ];
    for (let s of seleOver) {
      if (["a.gmoam_close_button"].indexOf(s) > -1) {
        let iSele = ["iframe[title='GMOSSP iframe']"];
        if (await this.silentIsExistEle(iSele[0], true, 1000)) {
          let iframe = await this.getEles(iSele[0], 1000);
          await this.driver.switchTo().frame(iframe[0]); // 違うフレームなのでそっちをターゲットに
          let inputEle = await this.getEle(s, 1000);
          if (await inputEle.isDisplayed()) {
            await this.clickEle(inputEle, 1000);
          } else this.logger.debug("オーバーレイは表示されてないです");
          // もとのフレームに戻す
          await this.driver.switchTo().defaultContent();
          return;
        }
      } else if (["#pfx_interstitial_close"].indexOf(s) > -1) {
        let iSele = ["iframe.profitx-ad-frame-markup"];
        if (await this.silentIsExistEle(iSele[0], true, 3000)) {
          let iframe = await this.getEles(iSele[0], 1000);
          if (await iframe[0].isDisplayed()) {
            await this.driver.switchTo().frame(iframe[0]); // 違うフレームなのでそっちをターゲットに
            let isExists = await this.silentIsExistEle(s, true, 1000);
            // もとのフレームに戻す
            await this.driver.switchTo().defaultContent();
            if (isExists)
              await this.exeScriptNoTimeOut(
                `document.querySelector("${iSele[0]}").contentWindow.document.querySelector("${s}").click()`
              );
            else if (await this.silentIsExistEle(s, true, 3000)) {
              await this.exeScriptNoTimeOut(
                `document.querySelector("${s}").click()`
              );
            }
            return;
          }
        } else if (await this.silentIsExistEle(s, true, 1000)) {
          let ele = await this.getEle(s, 1000);
          if (await ele.isDisplayed()) {
            await this.clickEle(ele, 1000);
            return;
          } else this.logger.debug("オーバーレイは表示されてないです");
        }
      } else if (await this.silentIsExistEle(s, true, 1000)) {
        let ele = await this.getEle(s, 1000);
        // if (s == seleOver[0]) {
        //   await this.exeScriptNoTimeOut(`arguments[0].click()`, ele);
        // } else
        if (await ele.isDisplayed()) {
          await this.clickEle(ele, 1000);
          return;
        } else this.logger.debug("オーバーレイは表示されてないです");
      }
    }
  }
}
// このサイトの共通処理クラス
class CriCommon extends CriMissonSupper {
  constructor(para) {
    super(para);
    this.logger.debug(`${this.constructor.name} constructor`);
  }
  async login() {
    let { retryCnt, account, logger, driver, siteInfo } = this.para;

    await driver.get(
      siteInfo.entry_url ? siteInfo.entry_url : "https://www.chobirich.com/"
    ); // エントリーページ表示
    let sele = ["#interstitialSpecialAd"];
    if (await this.isExistEle(sele[0], true, 1000)) {
      await this.driver.executeScript(
        `document.querySelector('${sele[0]}').setAttribute('style', 'display:none;');`
      );
    }
    // let seleIsLoggedIn = "p.g-navi__user__pt";
    let seleIsLoggedIn = "a[href='/mypage/point_details']>p.text-attention";
    // if (this.isMob) seleIsLoggedIn = "p.HeaderNav__userPt";
    logger.debug(11100);
    // ログインしてるかチェック(ログインの印がないことを確認)
    if (await this.isExistEle(seleIsLoggedIn, false, 2000)) {
      logger.debug(11101);
      // リンクが存在することを確認
      let seleLoginLink = "a[href='/account/login']";
      if (this.isMob || (await this.isExistEle(seleLoginLink, true, 2000))) {
        logger.debug(11102);
        let ele = await this.getEle(seleLoginLink, 2000);
        await this.clickEle(ele, 2000); // ログイン入力画面へ遷移
        let seleLoginLink2 = "a[href='/account/login/']";
        if (this.isMob) seleLoginLink2 = "div.login_btn>a";
        if (await this.isExistEle(seleLoginLink2, true, 2000)) {
          logger.debug(11102);
          let ele = await this.getEle(seleLoginLink2, 2000);
          await this.clickEle(ele, 2000); // ログイン入力画面へ遷移

          let seleInput = {
            id: "input[name='form[uid]']",
            pass: "input[name='form[pswd]']",
            login: "input.to_login_btn",
          };
          // アカウント（メール）入力
          let inputEle = await this.getEle(seleInput.id, 500);
          await inputEle.clear();
          inputEle.sendKeys(account[this.code].loginid);

          // パスワード入力
          inputEle = await this.getEle(seleInput.pass, 500);
          await inputEle.clear();
          inputEle.sendKeys(account[this.code].loginpass);

          let seleRecap = {
            // panel_iframe: "iframe[title*='reCAPTCHA ']", // Linuxだけかも
            panel_iframe: "iframe[title*='recaptcha']", // winだけかも
            panel: "[name='recaptcha']", // 適当
            auth_iframe: "div.g-recaptcha div iframe",
            auth: "div.recaptcha-checkbox-border",
          };
          // 私はロボットではありませんチェック　オン
          // その前に、frameが違うので、recaptchaのフレームに切り替える
          // <iframe title="reCAPTCHA" src="https://www.recaptcha.net/recaptcha/api2/anchor?ar=1&amp;k=6Le4XxITAAAAAPglAF9EweDm7t1UM-IA9lHKP3ye&amp;co=aHR0cHM6Ly9wZXguanA6NDQz&amp;hl=ja&amp;v=Ixi5IiChXmIG6rRkjUa1qXHT&amp;size=normal&amp;cb=agnd7j2qgvem" width="304" height="78" role="presentation" name="a-6edalsgmrj9e" frameborder="0" scrolling="no" sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-top-navigation allow-modals allow-popups-to-escape-sandbox"></iframe>
          let iframe = await this.getEle(seleRecap.auth_iframe, 1000);
          await driver.switchTo().frame(iframe); // 違うフレームなのでそっちをターゲットに
          inputEle = await this.getEle(seleRecap.auth, 1000);
          await inputEle.click();
          // もとのフレームに戻す
          await driver.switchTo().defaultContent();
          if (await this.isExistEle(seleRecap.panel_iframe, true, 2000)) {
            let res = await this.driver
              .findElement(By.css(seleRecap.panel_iframe))
              .isDisplayed();
            if (res) {
              // 画層識別が表示されたらログインを諦めて、メールを飛ばす
              logger.info("RECAPTCHA発生　手動でログインして！");
              await mailOpe.send(logger, {
                subject: `ログインできません[${this.code}]${conf.machine} RECAPTCHA発生`,
                contents: `${conf.machine} ${this.code} にログインできません`,
              });
              return;
            }
          }

          ele = await this.getEle(seleInput.login, 1000);
          await this.clickEle(ele, 4000);
          // ログインできてるか、チェック
          if (await this.isExistEle(seleIsLoggedIn, true, 2000)) {
            // ログインできてるのでOK
            logger.info("ログインできました！");
            return true;
          } else {
            // ログインできてないので、メール
            logger.info("ログインできませんでした");
            await mailOpe.send(logger, {
              subject: `ログインできません[${this.code}]${conf.machine}`,
              contents: `なぜか ${conf.machine} の ${this.code} にログインできません`,
            });
            return;
          }
        }
      } else {
        // 未ログインで、ログインボタンが見つかりません。
        await mailOpe.send(logger, {
          subject: `ログインできません[${this.code}]${conf.machine}`,
          contents: `これ何？ ${conf.machine} の ${this.code} にログインできません`,
        });
        return;
      }
    } else logger.debug("ログイン中なのでログインしません");
    return true;
  }
}

const { PartsCmManage } = require("./parts/parts-cm-manage.js");
// CM系のクッション
class CriCm extends CriMissonSupper {
  firstUrl = "https://dietnavi.com/pc/";
  targetUrl = "https://dietnavi.com/pc/game/";
  cmMissionList;
  constructor(para, cmMissionList) {
    super(para);
    this.cmMissionList = cmMissionList;
    this.logger.debug(`${this.constructor.name} constructor`);
  }
  async do() {
    let { retryCnt, account, logger, driver, siteInfo } = this.para;
    await this.openUrl(this.targetUrl); // 操作ページ表示
    let sele = ["img[src*='pic_cmkuji.gif']"];
    if (await this.isExistEle(sele[0], true, 2000)) {
      let eles = await this.getEles(sele[0], 3000);
      await this.clickEle(eles[0], 2000);
      let wid = await driver.getWindowHandle();
      await this.changeWindow(wid); // 別タブに移動する
      let cmManage = new PartsCmManage(
        this.para,
        this.cmMissionList,
        "https://dietnavi.cmnw.jp/game/"
      );
      await cmManage.do();
      await driver.close(); // このタブを閉じて
      await driver.switchTo().window(wid); // 元のウインドウIDにスイッチ
    }
  }
}
// クリック
class CriClick extends CriMissonSupper {
  firstUrl = "https://www.chobirich.com/";
  targetUrl = "https://dietnavi.com/pc/daily_click.php";
  constructor(para) {
    super(para);
    this.logger.debug(`${this.constructor.name} constructor`);
  }
  async do() {
    let { retryCnt, account, logger, driver, siteInfo } = this.para;
    logger.info(`${this.constructor.name} START`);

    let sele = [
      "div.tokusen_bnr a img",
      ".clickstamp_list a img",
      ".clickstamp_list a img",
    ];
    let urlList = [
      this.firstUrl,
      "https://www.chobirich.com/shopping/",
      "https://www.chobirich.com/earn/",
    ];
    for (let j = 0; j < sele.length; j++) {
      await this.openUrl(urlList[j]); // 操作ページ表示
      if (await this.isExistEle(sele[j], true, 2000)) {
        let eles = await this.getEles(sele[j], 2000);
        for (let i = 0; i < eles.length; i++) {
          await this.clickEleScrollWeak(eles[i], 4000, 70);
          await this.closeOtherWindow(driver);
        }
      }
    }
    logger.info(`${this.constructor.name} END`);
    return D.STATUS.DONE;
  }
}
// クリック(mobile)
class CriClickMob extends CriMissonSupper {
  firstUrl = "https://www.chobirich.com/";
  targetUrl = "https://www.chobirich.com/game/";
  constructor(para) {
    super(para);
    this.logger.debug(`${this.constructor.name} constructor`);
  }
  async do() {
    let { retryCnt, account, logger, driver, siteInfo } = this.para;
    logger.info(`${this.constructor.name} START`);
    let res = D.STATUS.FAIL;
    try {
      let sele = [
        "a>img[alt='きたよ!ボタン']",
        "div.co-tac>a",
        "a>img[alt='TAPでスタンプ']",
        "p.list_left>img:not([alt='“済”'])",
        "a.stamp__modal__item-confirm-btn", // 4
        "",
        "",
        "",
      ];
      await this.openUrl(this.targetUrl); // 操作ページ表示
      if (await this.isExistEle(sele[0], true, 2000)) {
        let ele = await this.getEle(sele[0], 2000);
        await this.clickEleScrollWeak(ele, 2000, 150);
        if (await this.isExistEle(sele[1], true, 2000)) {
          ele = await this.getEle(sele[1], 2000);
          await this.clickEleScrollWeak(ele, 2000, 150);
        }
      }
      res = D.STATUS.DONE;
      await this.openUrl(this.targetUrl); // 操作ページ表示
      if (await this.isExistEle(sele[2], true, 2000)) {
        let ele = await this.getEle(sele[2], 2000);
        await this.clickEleScrollWeak(ele, 2000, 150);
        if (await this.isExistEle(sele[3], true, 2000)) {
          let eles = await this.getEles(sele[3], 2000);
          let limit = eles.length;
          for (let i = 0; i < limit; i++) {
            if (i !== 0) {
              if (await this.isExistEle(sele[3], true, 2000)) {
                eles = await this.getEles(sele[3], 2000);
              } else break;
            }
            let ele2 = null;
            try {
              ele2 = await this.getElesXFromEle(eles[0], "ancestor::a");
            } catch (e) {
              logger.debug(e);
            }
            await this.clickEleScrollWeak(ele2[0], 2000, 150); // 常に0
            if (await this.isExistEle(sele[4], true, 2000)) {
              ele = await this.getEle(sele[4], 2000);
              await this.clickEleScrollWeak(ele, 3000, 150);
              await driver.navigate().back(); // 戻って
              await driver.navigate().refresh(); // 更新
            }
          }
        }
      }
    } catch (e) {
      logger.warn(e);
    }
    logger.info(`${this.constructor.name} END`);
    return res;
  }
}
// イチオシ　mobile
class CriStamp extends CriMissonSupper {
  firstUrl = "https://www.chobirich.com/";
  targetUrl = "https://www.chobirich.com/game/";
  constructor(para) {
    super(para);
    this.logger.debug(`${this.constructor.name} constructor`);
  }
  async do() {
    let { retryCnt, account, logger, driver, siteInfo } = this.para;
    logger.info(`${this.constructor.name} START`);
    let res = D.STATUS.FAIL;
    try {
      let sele = [
        "a>img[alt='きたよ!ボタン']",
        "p.list_left>img:not([alt='“済”'])",
        "a.stamp__modal__item-confirm-btn", // 2
      ];
      await this.openUrl(this.targetUrl); // 操作ページ表示
      if (await this.isExistEle(sele[0], true, 2000)) {
        let ele = await this.getEle(sele[0], 2000);
        await this.clickEleScrollWeak(ele, 2000, 150);
        await this.hideOverlay();
        if (await this.isExistEle(sele[1], true, 2000)) {
          let eles = await this.getEles(sele[1], 2000);
          let limit = eles.length;
          for (let i = 0; i < limit; i++) {
            if (i !== 0) {
              if (await this.isExistEle(sele[1], true, 2000)) {
                eles = await this.getEles(sele[1], 2000);
              } else break;
            }
            let eles2 = null;
            try {
              eles2 = await this.getElesXFromEle(eles[0], "ancestor::a");
            } catch (e) {
              logger.debug(e);
            }
            await this.clickEleScrollWeak(eles2[0], 2000, 150); // 常に0
            if (await this.isExistEle(sele[2], true, 2000)) {
              ele = await this.getEle(sele[2], 2000);
              await this.clickEleScrollWeak(ele, 3000, 150);
              await driver.navigate().back(); // 戻って
              await driver.navigate().refresh(); // 更新
            }
          }
        }
      }
      res = D.STATUS.DONE;
    } catch (e) {
      logger.warn(e);
    }
    logger.info(`${this.constructor.name} END`);
    return res;
  }
}
// tap25　mobile
class CriTap25 extends CriMissonSupper {
  firstUrl = "https://www.chobirich.com/";
  targetUrl = "https://www.chobirich.com/game/";
  constructor(para) {
    super(para);
    this.logger.debug(`${this.constructor.name} constructor`);
  }
  async do() {
    let { retryCnt, account, logger, driver, siteInfo } = this.para;
    logger.info(`${this.constructor.name} START`);
    let res = D.STATUS.FAIL;
    try {
      let sele = [
        "a>img[alt='TAP25']",
        "div.button2",
        "#enchant-stage div.button", // 2
        "iframe[src='start.php']",
        "div[style*='timeup.png']", // 4
        "img[src='./img/close.gif']",
        "a[href='./index.php']>img",
        "",
        "",
      ];
      await this.openUrl(this.targetUrl); // 操作ページ表示
      if (await this.isExistEle(sele[0], true, 2000)) {
        let ele = await this.getEle(sele[0], 2000);
        await this.clickEleScrollWeak(ele, 2000, 150);
        if (await this.isExistEle(sele[3], true, 2000)) {
          let iframe = await this.getEle(sele[3], 1000);
          await driver.switchTo().frame(iframe); // 違うフレームなのでそっちをターゲットに
          for (let j = 0; j < 3; j++) {
            if (await this.isExistEle(sele[1], true, 2000)) {
              let ele = await this.getEle(sele[1], 2000);
              await this.clickEleScrollWeak(ele, 2000, 150);

              if (await this.isExistEle(sele[2], true, 2000)) {
                let eles = await this.getEles(sele[2], 2000);
                let limit = eles.length;
                for (let i = 1; i <= limit; i++) {
                  if (i !== 0) {
                    if (await this.isExistEle(sele[2], true, 2000)) {
                      eles = await this.getEles(sele[2], 2000);
                    } else break;
                  }
                  for (let el of eles) {
                    if (i.toString() == (await el.getText())) {
                      // 数字と一致したらクリックしてブレイク
                      await this.clickEleScrollWeak(el, 300, 150);
                      break;
                    }
                  }
                }
                for (let i = 0; i < 2; i++) {
                  if (await this.isExistEle(sele[5], true, 2000)) {
                    let ele = await this.getEle(sele[5], 2000);
                    await this.clickEleScrollWeak(ele, 3000, 150);
                    if (await this.isExistEle(sele[6], true, 2000)) {
                      ele = await this.getEle(sele[6], 2000);
                      await this.clickEleScrollWeak(ele, 3000, 150);
                      if (await this.isExistEle(sele[3], true, 2000)) {
                        let iframe = await this.getEle(sele[3], 1000);
                        await driver.switchTo().frame(iframe); // 違うフレームなのでそっちをターゲットに
                      }
                    }
                  }
                }
              }
            }
          }
        }
        // もとのフレームに戻す
        await driver.switchTo().defaultContent();
      }
      res = D.STATUS.DONE;
    } catch (e) {
      logger.warn(e);
    }
    logger.info(`${this.constructor.name} END`);
    return res;
  }
}
// 広告付きアンケート
class CriAnq extends CriMissonSupper {
  firstUrl = "https://www.chobirich.com/";
  targetUrl = "https://www.chobirich.com/mypage/research/";
  constructor(para) {
    super(para);
    this.logger.debug(`${this.constructor.name} constructor`);
  }
  async do() {
    let { retryCnt, account, logger, driver, siteInfo } = this.para;
    await this.openUrl(this.targetUrl); // 操作ページ表示
    let res = D.STATUS.FAIL;
    let sele = [
      "div.research_box_03 td>p.btn_answer>a",
      "div.btn_next>input",
      "h2.question", // 2
      ".answer label",
      "div.btn_getpoint", // 4
      "",
      "", // 6
      "",
      ".ifr_enquete>iframe",
      "div.btn_getpoint",
    ];
    await this.openUrl(this.targetUrl); // 操作ページ表示

    if (await this.isExistEle(sele[0], true, 2000)) {
      let eles = await this.getEles(sele[0], 3000);
      let limit = eles.length;
      let skip = 0;
      for (let i = 0; i < limit; i++) {
        if (i !== 0 && (await this.isExistEle(sele[0], true, 2000)))
          eles = await this.getEles(sele[0], 3000);
        let ele = eles[eles.length - 1 - skip]; // 下から
        await this.clickEleScrollWeak(ele, 4000, 70);
        let wid = await driver.getWindowHandle();
        await this.changeWindow(wid); // 別タブに移動する
        try {
          let seleIframe = [".ifr_enquete>iframe"];
          if (await this.isExistEle(seleIframe[0], true, 3000)) {
            let iframe = await this.getEle(seleIframe[0], 1000);
            await driver.switchTo().frame(iframe); // 違うフレームなのでそっちをターゲットに
            // await driver.switchTo().defaultContent(); // もとのフレームに戻す
            if (await this.isExistEle(sele[1], true, 2000)) {
              ele = await this.getEle(sele[1], 3000);
              await this.clickEleWrap(ele, 3000, iframe);
              for (let i = 0; i < 20; i++) {
                if (await this.isExistEle(sele[2], true, 2000)) {
                  ele = await this.getEle(sele[2], 3000);
                  let q = await ele.getText();
                  q = q.split("\n").join("");
                  q = q.split("\t").join("");
                  let regex = "(Q\\d+)、*";
                  let matches = q.match(regex);
                  logger.info(q);
                  let choiceNum = 0,
                    qNo = matches.length > 1 ? matches[1] : "",
                    ansSele = sele[3];
                  switch (qNo) {
                    case "Q1": // Q1 あなたの性別をお知らせください。（ひとつだけ）
                      break;
                    case "Q2": // Q2. あなたの年齢をお知らせください。（ひとつだけ）
                    case "Q4": // Q4. あなたの居住地をお知らせください。（ひとつだけ）
                      choiceNum = 2;
                      break;
                    case "Q3": // Q3. あなたのご職業をお知らせください。（ひとつだけ）
                      choiceNum = 10;
                      break;
                    default: // ランダムで。 Q5~Q10
                      choiceNum = -1; // 仮値
                  }
                  // if (ansSele === sele[3] && !(await this.isExistEle(ansSele, true, 2000))) {
                  //   ansSele = sele[4];
                  // }

                  if (await this.isExistEle(ansSele, true, 2000)) {
                    let eles = await this.getEles(ansSele, 3000);
                    if (choiceNum === -1) {
                      choiceNum = libUtil.getRandomInt(0, eles.length); // 最後は否定的な選択肢なので選ばないのがいいと思ったが、問題なさそう
                    }
                    // if (ansSele === sele[3]) {
                    //   let select = new Select(eles[0]);
                    //   if (!choiceNum) choiceNum++;
                    //   await select.selectByValue(choiceNum.toString());
                    // } else {
                    // if (qNo === "Q1" && eles.length === 3) isKensyoFlag = true;
                    // if (isKensyoFlag) choiceNum = libUtil.getRandomInt(1, eles.length);
                    await this.clickEleWrap(eles[choiceNum], 2000, iframe);
                    // }
                    if (await this.isExistEle(sele[1], true, 2000)) {
                      ele = await this.getEle(sele[1], 3000);
                      await this.clickEleWrap(ele, 2000, iframe); // 次のページ
                    }
                  }
                } else break;
              }
              if (await this.isExistEle(sele[4], true, 2000)) {
                ele = await this.getEle(sele[4], 3000);
                await this.clickEleWrap(ele, 3000, iframe);
                // let wid2 = await driver.getWindowHandle();
                // await this.changeWindow();
                // await driver.close(); // 最後に無駄なタブが開くので閉じる
                // await driver.switchTo().window(wid2); // 元のウインドウIDにスイッチ
              }
            }
          } else skip++;
        } catch (e) {
          logger.warn(e);
        } finally {
          await driver.close(); // このタブを閉じて(picはこの前に閉じちゃう)
          await driver.switchTo().window(wid); // 元のウインドウIDにスイッチ
          await driver.navigate().refresh(); // 画面更新  しないとスタンプが反映されん
        }
      }
    }
    return res;
  }
  async clickEleWrap(ele, time, iframe) {
    let rect = await ele.getRect();
    let y = rect.y;
    await this.driver.switchTo().defaultContent(); // もとのフレームに戻す
    await this.driver.executeScript(`window.scrollTo(0, ${y});`);
    await this.driver.switchTo().frame(iframe); // 違うフレームなのでそっちをターゲットに

    await this.clickEle(ele, time);
    // await this.driver.executeScript('document.body.style.zoom = "25%"');
  }
}
const { PartsAnkPark } = require("./parts/parts-ank-park.js");
// アンケートパーク mobile用
class CriAnqPark extends CriMissonSupper {
  firstUrl = "https://www.chobirich.com/";
  targetUrl = "https://www.chobirich.com/mypage/research/";
  constructor(para) {
    super(para);
    this.logger.debug(`${this.constructor.name} constructor`);
  }
  async do() {
    let { retryCnt, account, logger, driver, siteInfo } = this.para;
    await this.openUrl(this.targetUrl); // 操作ページ表示
    let res = D.STATUS.FAIL;
    let AnkPark = new PartsAnkPark(this.para);
    let sele = [
      "a>img[src*='https://ms.cdn.chobirich.com/seagull/upload_image/20260824101506_bnr_675_160.png']",
      ".enquete-list td.cate",
      ".enquete-list td.status>a", // 2
      "td>form>input[name='submit']",
    ];
    if (await this.isExistEle(sele[0], true, 2000)) {
      let ele0 = await this.getEle(sele[0], 3000);
      await this.clickEle(ele0, 3000, 100);
      let wid = await driver.getWindowHandle();
      await this.changeWindow(wid); // 別タブに移動する
      await this.hideOverlay();

      try {
        if (await this.isExistEle(sele[1], true, 2000)) {
          let eles = await this.getEles(sele[1], 3000);
          let limit = eles.length;
          for (let i = 0; i < limit; i++) {
            if (i !== 0 && (await this.isExistEle(sele[1], true, 2000)))
              eles = await this.getEles(sele[1], 3000);
            await this.hideOverlay();
            let text = await eles[eles.length - 1].getText();
            text = text.split("\n").join("").split("\n").join("");
            if (await this.isExistEle(sele[2], true, 2000)) {
              let eles2 = await this.getEles(sele[2], 3000);
              await driver.executeScript(
                `window.scrollTo(0, document.body.scrollHeight);`
              );
              let ele = eles2[eles.length - 1];
              let ele2 = null;
              try {
                ele2 = await this.getElesXFromEle(ele, "ancestor::tr");
                ele2 = await this.getElesFromEle(ele2[0], sele[3]);
              } catch (e) {
                logger.debug(e);
              }
              let script = "arguments[0]";
              if (ele2 && ele2.length) {
                ele = ele2[0]; // 回答ボタンが実際別の場合が半分くらいあるので置き換え
                script = "arguments[0].closest('form')";
              }
              await this.driver.executeScript(`${script}.setAttribute('target', '_blank');`, ele);
              await this.clickEle(ele, 3000);
              // let action = await driver.actions();
              // await action.keyDown(Key.CONTROL).click(ele).keyUp(Key.CONTROL).perform();
              // await this.sleep(2000);
              let wid2 = await driver.getWindowHandle();
              await this.changeWindow(wid2); // 別タブに移動する

              switch (text.trim()) {
                case "MIX":
                  res = await AnkPark.doMobMix();
                  break;
                // case "偉人":
                //   res = await AnkPark.doMobIjin();
                //   break;
                case "ひらめき":
                  res = await AnkPark.doMobHirameki();
                  break;
                case "漫画":
                  res = await AnkPark.doMobManga();
                  break;
                case "動物図鑑":
                  res = await AnkPark.doMobZukan();
                  break;
                case "コラム":
                  res = await AnkPark.doMobColum();
                  break;
                case "日本百景":
                  res = await AnkPark.doMobJapan();
                  break;
                case "観察力":
                  res = await AnkPark.doMobSite();
                  break;
                case "料理":
                  res = await AnkPark.doMobCook();
                  break;
                case "写真":
                  res = await AnkPark.doMobPhoto();
                  break;
              }
              try {
                await driver.close(); // このタブを閉じて
                await driver.switchTo().window(wid2); // 元のウインドウIDにスイッチ
              } catch (e) {
                logger.warn(e);
              }
              await driver.navigate().refresh(); // 画面更新  しないとスタンプが反映されん
              await driver.sleep(1000);
            }
          }
        } else {
          res = D.STATUS.DONE;
        }
      } catch (e) {
        logger.warn(e);
      } finally {
        await driver.close(); // このタブを閉じて(picはこの前に閉じちゃう)
        await driver.switchTo().window(wid); // 元のウインドウIDにスイッチ
      }
    }
    return res;
  }
}
// ハッピーアンケート mobile用
class CriAnqHappy extends CriMissonSupper {
  firstUrl = "https://www.chobirich.com/";
  targetUrl = "https://www.chobirich.com/mypage/research/";
  constructor(para) {
    super(para);
    this.logger.debug(`${this.constructor.name} constructor`);
  }
  async do() {
    let { retryCnt, account, logger, driver, siteInfo } = this.para;
    await this.openUrl(this.targetUrl); // 操作ページ表示
    let res = D.STATUS.FAIL;
    let sele = [
      "#koffice_surveys td>a",
      "div.question-box a",
      "a.next-button", // 2
      "input.submit-button",
      ".answer-list>p", // 4
      "#next-button:not([style*='display: none'])",
      "a>img[src*='enquetesquare']", // 6
      ".answer-list label",
      "div.question-title", // 8
    ];
    let skip = 0; // バグって完了できないやつがあるのでスキップ
    if (await this.isExistEle(sele[6], true, 2000)) {
      let ele = await this.getEle(sele[6], 3000);
      await this.clickEle(ele, 3000, 50);
      let wid = await driver.getWindowHandle();
      await this.changeWindow(wid); // 別タブに移動する
      try {
        if (await this.isExistEle(sele[1], true, 2000)) {
          let eles = await this.getEles(sele[1], 3000);
          let limit = eles.length < 750 ? eles.length : 50;
          for (let j = 0; j < limit; j++) {
            let wid2 = await driver.getWindowHandle();
            if (await this.isExistEle(sele[8], true, 2000)) {
              eles = await this.getEles(sele[8], 3000);
              let title = await eles[skip].getText();
              if (
                [
                  "書店について",
                  "好きな飲み物に関して",
                  "キャラクターに関するアンケート",
                  "自分の人生観、人間関係に関するアンケート",
                  "好きな生物に関するアンケート",
                  "あなたのペットに対する考えとイメージに関するアンケート",
                  "家事に関するアンケート",
                  "バッグについてのアンケート",
                  "二次創作に関するアンケート",
                ].indexOf(title) > -1
              ) {
                skip++;
                continue;
              }
            }
            if (await this.isExistEle(sele[1], true, 2000)) {
              for (let i = 0; i < 1; i++) {
                // 隠れてるので全部オープン
                if (await this.isExistEle(sele[5], true, 2000)) {
                  let ele = await this.getEle(sele[5], 3000);
                  await this.clickEle(ele, 3000, 300);
                } else break;
              }
              // eles = await this.getEles(sele[1], 10000);
              // await this.clickEle(eles[eles.length -1], 3000);

              eles = await this.getEles(sele[1], 3000);
              await this.clickEle(eles[skip], 3000, 300);
              if (await this.isExistEle(sele[2], true, 2000)) {
                ele = await this.getEle(sele[2], 3000);
                // await this.clickEle(ele, 3000, 500, this.isMob);
                await this.exeScriptNoTimeOut(`arguments[0].click()`, ele);
                await this.sleep(2000);
                await this.closeElesWindowAndAlert([wid, wid2]);
                let isStartPage = true;
                for (let i = 0; i < 30; i++) {
                  let currentUrl = await driver.getCurrentUrl();
                  // 広告が画面いっぱいに入る時がある
                  if (
                    currentUrl.indexOf("https://chobirich.enquete.vip/") === -1
                  ) {
                    await driver.navigate().back(); // 広告をクリックしたぽいので戻る
                    await this.sleep(2000);
                    logger.info("広告をクリックさせられたのでbackします");
                    let iBreak = false;
                    for (let k = 0; k < 5; k++) {
                      currentUrl = await driver.getCurrentUrl();
                      if (
                        currentUrl.indexOf("https://chobirich.enquete.vip/") ===
                        -1
                      ) {
                        await driver.navigate().back(); // 広告をクリックしたぽいので戻る
                        await this.sleep(2000);
                        logger.info("広告をクリックさせられたのでbackします");
                      } else {
                        currentUrl = await driver.getCurrentUrl();
                        if (
                          currentUrl.indexOf(
                            "https://chobirich.enquete.vip/start"
                          ) === 0
                        ) {
                          await driver.navigate().back(); // 一覧からやり直す
                          await this.sleep(2000);
                          iBreak = true;
                        } else if (
                          currentUrl.indexOf(
                            "https://chobirich.enquete.vip/question"
                          ) === 0
                        ) {
                          // ナニモシナイ
                        } else if (isStartPage) iBreak = true;
                        break;
                      }
                    }
                    if (iBreak) break;
                    await driver.navigate().refresh(); // 画面更新
                    await this.sleep(2000);
                    i--;
                  }
                  if (await this.isExistEle(sele[4], true, 2000)) {
                    isStartPage = false;
                    let ele = await this.getEle(sele[4], 3000);
                    let q = await ele.getText();
                    logger.info(`${i}つ目 ${q}`);
                    let choiceNum = 0;
                    let keyIndex = -1;
                    [
                      "性別",
                      "年齢",
                      "住んでいる地方は", // 2
                    ].some((key, i) => {
                      if (q.indexOf(key) > -1) {
                        keyIndex = i;
                        return true;
                      }
                    });
                    switch (keyIndex) {
                      case 0:
                        break;
                      case 1:
                        choiceNum = 3;
                        break;
                      case 2:
                        choiceNum = 2;
                        break;
                      default:
                        choiceNum = -1;
                    }
                    if (await this.isExistEle(sele[7], true, 2000)) {
                      let eles = await this.getEles(sele[7], 3000);
                      if (choiceNum === -1)
                        choiceNum = libUtil.getRandomInt(0, eles.length);
                      if (choiceNum >= eles.length) choiceNum = eles.length - 1;
                      // await this.clickEle(eles[choiceNum], 3000, 500);
                      await this.exeScriptNoTimeOut(
                        `arguments[0].click()`,
                        eles[choiceNum]
                      );
                      await this.sleep(2000);
                      let done = await this.closeElesWindowAndAlert([
                        wid,
                        wid2,
                      ]);
                      if (await this.isExistEle(sele[3], true, 2000)) {
                        let ele = await this.getEle(sele[3], 3000);
                        // await this.clickEle(ele, 3000, 500, this.isMob);
                        await this.exeScriptNoTimeOut(
                          `arguments[0].click()`,
                          ele
                        );
                        await this.sleep(2000);
                        if (
                          (await this.closeElesWindowAndAlert([wid, wid2])) ||
                          done
                        )
                          i--;
                      }
                    }
                  } else if (isStartPage) {
                    if (await this.isExistEle(sele[2], true, 2000)) {
                      ele = await this.getEle(sele[2], 3000);
                      // await this.clickEle(ele, 3000, 500, this.isMob);
                      await this.exeScriptNoTimeOut(
                        `arguments[0].click()`,
                        ele
                      );
                      await this.sleep(2000);
                      await this.closeElesWindowAndAlert([wid, wid2]);
                      i--;
                      continue;
                    }
                  } else break;
                }
                if (await this.isExistEle(sele[2], true, 2000)) {
                  let ele = await this.getEle(sele[2], 3000);
                  // await this.clickEle(ele, 3000, 500, this.isMob);
                  await this.exeScriptNoTimeOut(`arguments[0].click()`, ele);
                  await this.sleep(2000);
                  await this.closeElesWindowAndAlert([wid, wid2]);
                } else {
                  skip++;
                  await driver.close(); // このタブを閉じて(picはこの前に閉じちゃう)
                  await driver.switchTo().window(wid); // 元のウインドウIDにスイッチ
                  if (await this.isExistEle(sele[6], true, 2000)) {
                    ele = await this.getEle(sele[6], 3000);
                    await this.clickEle(ele, 3000, 300);
                    await this.changeWindow(wid); // 別タブに移動する
                  }
                }
              }
            }
          }
        }
        res = D.STATUS.DONE;
      } catch (e) {
        logger.warn(e);
      } finally {
        await driver.close(); // このタブを閉じて
        await driver.switchTo().window(wid); // 元のウインドウIDにスイッチ
        // await driver.navigate().refresh(); // 画面更新  しないとスタンプが反映されん
      }
    }
    return res;
  }
}
const { PartsFurufuru } = require("./parts/parts-furufuru.js");
// ふるふる
class CriGameFurufuru extends CriMissonSupper {
  firstUrl = "https://www.chobirich.com/";
  targetUrl = "https://www.chobirich.com/game/";
  constructor(para) {
    super(para);
    this.logger.debug(`${this.constructor.name} constructor`);
  }
  async do() {
    let { retryCnt, account, logger, driver, siteInfo } = this.para;
    let res = D.STATUS.FAIL;
    let Furufuru = new PartsFurufuru(this.para);
    let sele = ["img[alt='ちょびんくんふるふるパニック']"];
    let gameUrlHost = "https://chobirich.dropgame.jp/";
    if (this.isMob) gameUrlHost = "https://chobirich-sp.dropgame.jp/";
    await this.openUrl(this.targetUrl); // 操作ページ表示
    if (await this.isExistEle(sele[0], true, 2000)) {
      let eles = await this.getEles(sele[0], 3000);
      await this.clickEleScrollWeak(eles[0], 2000, 100);
      let wid = await driver.getWindowHandle();
      await this.changeWindow(wid); // 別タブに移動する
      res = await Furufuru.doFuru(gameUrlHost, wid);
    }
    return res;
  }
}
// ふるふるの探し
class CriGameFurufuruSearch extends CriMissonSupper {
  firstUrl = "https://www.chobirich.com/";
  targetUrl = "https://www.chobirich.com/game/";
  constructor(para) {
    super(para);
    this.logger.debug(`${this.constructor.name} constructor`);
  }
  async do() {
    let { retryCnt, account, logger, driver, siteInfo } = this.para;
    let res = D.STATUS.FAIL;
    let Furufuru = new PartsFurufuru(this.para);
    let sele = ["img[alt='ちょびんくんふるふるパニック']"];
    let gameUrlHost = "https://chobirich.dropgame.jp/";
    if (this.isMob) gameUrlHost = "https://chobirich-sp.dropgame.jp/";
    await this.openUrl(this.targetUrl); // 操作ページ表示
    if (await this.isExistEle(sele[0], true, 2000)) {
      let eles = await this.getEles(sele[0], 3000);
      await this.clickEleScrollWeak(eles[0], 2000, 100);
      let wid = await driver.getWindowHandle();
      await this.changeWindow(wid); // 別タブに移動する
      res = await Furufuru.doSearch(gameUrlHost, wid);
    }
    return res;
  }
}
const { PartsGame } = require("./parts/parts-game.js");
// クッキング おて 天気 卵 mobile
class CriGameContents extends CriMissonSupper {
  firstUrl = "https://www.chobirich.com/";
  targetUrl = "https://www.chobirich.com/game/";
  mission = "";
  constructor(para, mType) {
    super(para);
    this.mission = mType;
    this.logger.debug(`${this.constructor.name} constructor`);
  }
  async do() {
    let { retryCnt, account, logger, driver, siteInfo } = this.para;
    let res = D.STATUS.FAIL;
    let PGame = new PartsGame(this.para, this.mission);
    let se;
    // case D.MISSION.GAME_COOK:
    //   case D.MISSION.GAME_EGG:
    //   case D.MISSION.GAME_TENKI:
    //   case D.MISSION.GAME_OTE:

    if (this.mission == D.MISSION.GAME_COOK) se = ["img[src*='cooking_90_90']"];
    else if (this.mission == D.MISSION.GAME_EGG)
      se = ["img[src*='eggchoice_90_90']"];
    else if (this.mission == D.MISSION.GAME_TENKI)
      se = ["img[src*='otenki_90_90']"];
    else if (this.mission == D.MISSION.GAME_OTE) se = ["img[src*='ote_90_90']"];
    await this.openUrl(this.targetUrl); // 操作ページ表示
    if (await this.isExistEle(se[0], true, 2000)) {
      let el = await this.getEle(se[0], 3000);
      await this.clickEleScrollWeak(el, 2000, 100);
      await this.ignoreKoukoku();
      let wid = await driver.getWindowHandle();
      await this.changeWindow(wid); // 別タブに移動する
      res = await PGame.doMethod(wid);
    }
    return res;
  }
}

const { PartsQuizKentei } = require("./parts/parts-quiz-kentei.js");
// ポイントモール
class CriPointMoll extends CriMissonSupper {
  firstUrl = "https://www.chobirich.com/";
  targetUrl = "https://www.chobirich.com/game/";
  main = "";
  constructor(para, main) {
    super(para);
    this.main = main == D.MISSION.POINT_MOLL ? null : main;
    this.logger.debug(`${this.constructor.name} constructor`);
  }
  async do() {
    let { retryCnt, account, logger, driver, siteInfo } = this.para;
    logger.info(`${this.constructor.name} START`);
    let res = D.STATUS.FAIL;
    await this.openUrl(this.targetUrl); // 操作ページ表示
    const oriWid = await driver.getWindowHandle();
    let sele = ["img[alt='メダルモール']"];
    if (await this.isExistEle(sele[0], true, 2000)) {
      let ele = await this.getEle(sele[0], 3000);
      try {
        await this.clickEle(ele, 3000, 100);
        let wid = await driver.getWindowHandle();
        await this.changeWindow(wid); // 別タブに移動する
        let anqSeleMap = {
          [D.MISSION.MOLL_IJIN]: "div>img[src*='img_ijin.']",
          [D.MISSION.MOLL_HIRAMEKI]: "div>img[src*='img_hirameki.']",
          [D.MISSION.MOLL_FOOD]: "div>img[src*='img_food.']",
          [D.MISSION.MOLL_JAPAN]: "div>img[src*='img_hyakkei.']",
          [D.MISSION.MOLL_SITE]: "div>img[src*='img_kansatsu.']",
          [D.MISSION.MOLL_MANGA]: "div>img[src*='img_manga.']",
          [D.MISSION.MOLL_PHOTO]: "div>img[src*='img_photo.']",
          [D.MISSION.MOLL_COLUM]: "div>img[src*='img_column.']",
        };
        let anqSeleList = Object.values(anqSeleMap);
        let mainSeleMap = {
          ...anqSeleMap,
          [D.MISSION.MOLL_QUIZ_KENTEI_1]: "#game img[src*='img_quiz01']",
          [D.MISSION.MOLL_QUIZ_KENTEI_2]: "#game img[src*='img_quiz02']",
          [D.MISSION.MOLL_QUIZ_KENTEI_3]: "#game img[src*='img_quiz03']",
          [D.MISSION.MOLL_QUIZ_KENTEI_4]: "#game img[src*='img_quiz04']",
          [D.MISSION.MOLL_QUIZ_KENTEI_5]: "#game img[src*='img_quiz05']",
        };
        let gameSeleMap = {
          [D.MISSION.MOLL_KOKUHAKU]: "div>img[src*='img_kokuhaku']",
          [D.MISSION.MOLL_DOKOMADE]: "div>img[src*='nobi']",
          [D.MISSION.MOLL_TRAIN]: "div>img[src*='train']",
          [D.MISSION.MOLL_YUUSYA]: "div>img[src*='img_yusha']",
          [D.MISSION.MOLL_EGG]: "div>img[src*='egg_choice']",
          [D.MISSION.MOLL_HIGHLOW]: "div>img[src*='high_and_low']",
          [D.MISSION.MOLL_TENKI]: "div>img[src*='tenkiate']",
          [D.MISSION.MOLL_OTSUKAI]: `${this.isMob? "#enq": "#game"} img[src*='img_otsukai']`,
          [D.MISSION.MOLL_COOK]: `${this.isMob? "#enq": "#game"}  img[src*='img_cooking']`,
          [D.MISSION.MOLL_FASHION]: `${this.isMob? "#enq": "#game"}  img[src*='img_fashion']`,
          [D.MISSION.MOLL_OTE]: `${this.isMob? "#enter": "#enter"}  img[src*='img_ote']`,
          [D.MISSION.MOLL_BUS]: `${this.isMob? "#enter": "#game"}  img[src*='img_bus']`,
          [D.MISSION.MOLL_SUPPA]: `${this.isMob? "#enter": "#game"}  img[src*='img_sour']`,
          [D.MISSION.MOLL_KOTAE]: `${this.isMob? "#enter": "#game"}  img[src*='img_kotae']`,
          [D.MISSION.MOLL_GEKIKARA]: `${this.isMob? "#enter": "#game"}  img[src*='img_ramen']`,
        };
        mainSeleMap = Object.assign(mainSeleMap, gameSeleMap);
        let cSeleList = [
          // "img[src*='img_seiza']",　// なんか0しか稼げないので
          // ...Object.values(mainSeleMap), // 値を配列で列挙して展開
        ];
        if (this.main) {
          cSeleList = [mainSeleMap[this.main]]; // 単体実行
        } else {
          if (this.isMob) cSeleList = Object.values(anqSeleMap);
        }
        let Game = new PartsGame(this.para, this.main);
        let AnkPark = new PartsAnkPark(this.para);
        let QuizKentei = new PartsQuizKentei(this.para);
        let dirtyFlg = false;
        for (let cSele of cSeleList) {
          dirtyFlg = true;
          if (await this.isExistEle(cSele, true, 2000)) {
            ele = await this.getEle(cSele, 3000);
            // #region 別タブにする--
            let windowHandles = await driver.getAllWindowHandles();
            let targetUrl = await driver.executeScript(
              "const link = arguments[0].closest('a'); return link ? link.href : null;",
              ele,
            );
            if (targetUrl) {
              await driver.executeScript("window.open(arguments[0], '_blank');", targetUrl);
            } else {
              await driver.actions().keyDown(Key.CONTROL).click(ele).keyUp(Key.CONTROL).perform();
            }
            await driver.wait(
              async () => (await driver.getAllWindowHandles()).length > windowHandles.length,
              3000,
            );
            let wid2 = await driver.getWindowHandle();
            await this.changeWindow(wid2); // 別タブに移動できていない。。
            // #endregion--

            if (cSele.indexOf("img_quiz0") > -1) {
              // クイズ検定系
              res = await QuizKentei.startKentei();
            } else if (cSele.indexOf("img_seiza") > -1) {
              // 占い
              let execCls = new Uranai(this.para);
              res = await execCls.do();
            } else if (Object.values(gameSeleMap).indexOf(cSele) > -1) {
              res = await Game.doMethod();
            } else if (anqSeleList.indexOf(cSele) > -1) {
              try {
                let se = ["div>a:not(.answered)"];
                if (await this.isExistEle(se[0], true, 3000)) {
                  let eles = await this.getEles(se[0], 3000);
                  let limit = eles.length;
                  for (let i = 0; i < limit; i++) {
                    if (i != 0 && (await this.isExistEle(se[0], true, 3000))) eles = await this.getEles(se[0], 3000);
                    let wid3 = await driver.getWindowHandle();
                    await this.hideOverlay();
                    if (cSele == mainSeleMap[D.MISSION.MOLL_HIRAMEKI]) {
                      // 終了後一覧に戻らずブラウザが閉じるので、矯正別タブで
                      let rect = await eles[eles.length - 1].getRect();
                      await driver.executeScript(`window.scrollTo(0, ${rect.y});`);
                      let action = await driver.actions();
                      await action
                        .keyDown(Key.CONTROL)
                        .click(eles[eles.length - 1])
                        .keyUp(Key.CONTROL)
                        .perform();
                      await this.sleep(2000);
                      await this.changeWindow(wid3); // 別タブに移動する
                    } else {
                      await this.exeScriptNoTimeOut(`arguments[0].click()`, eles[eles.length - 1]);
                      // await this.clickEle(eles[eles.length - 1], 2000);
                    }
                    // // アンケート系
                    // switch (cSele) {
                    //   case mainSeleMap[D.MISSION.MOLL_IJIN]: // "偉人":
                    //     res = await AnkPark.doMobIjin();
                    //     break;
                    //   case mainSeleMap[D.MISSION.MOLL_HIRAMEKI]: //"ひらめき":
                    //     res = await AnkPark.doMobHirameki();
                    //     await this.closeDriver(); // このタブを閉じて
                    //     await driver.switchTo().window(wid3); // 別タブが閉じるので、一覧が表示されてるタブへスイッチ
                    //     break;
                    //   case mainSeleMap[D.MISSION.MOLL_MANGA]: //"漫画":
                    //     res = await AnkPark.doMobManga();
                    //     break;
                    //   case mainSeleMap[D.MISSION.MOLL_COLUM]: //"コラム":
                    //     res = await AnkPark.doMobColum();
                    //     break;
                    //   case mainSeleMap[D.MISSION.MOLL_JAPAN]: //"日本百景":
                    //     res = await AnkPark.doMobJapan();
                    //     break;
                    //   case mainSeleMap[D.MISSION.MOLL_SITE]: //"観察力":
                    //     res = await AnkPark.doMobSite();
                    //     break;
                    //   case mainSeleMap[D.MISSION.MOLL_FOOD]: //"料理":
                    //     res = await AnkPark.doMobCook();
                    //     break;
                    //   case mainSeleMap[D.MISSION.MOLL_PHOTO]: // "写真":
                    //     res = await AnkPark.doMobPhoto();
                    //     break;
                    // }
                    await driver.navigate().refresh(); // 画面更新  しないとエラー画面になる
                  }
                } else res = D.STATUS.DONE;
              } catch (e) {
                logger.warn(e);
              }
            } else if (cSele.indexOf("aaaaa") > -1) {
            }
            if (wid2 != wid) {
              await driver.close(); // このタブを閉じて(picはこの前に閉じちゃう)
              await driver.switchTo().window(wid2); // 元のウインドウIDにスイッチ
            }
          }
        }
        if (!(dirtyFlg && res == D.STATUS.FAIL)) res = D.STATUS.DONE;
      } catch (e) {
        logger.warn(e);
      } finally {
        try {
          await driver.close(); // このタブを閉じて(picはこの前に閉じちゃう)
          await driver.switchTo().window(oriWid); // 元のウインドウIDにスイッチ
        } catch (e) {}
      }
    }
    logger.info(`${this.constructor.name} END`);
    return res;
  }
}

exports.CriCommon = CriCommon;
exports.Cri = CriBase;
