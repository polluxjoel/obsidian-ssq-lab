# 第三方组件、数据与参考资料

本页把随仓库分发的组件、运行时可选访问的服务，以及只用于调研的资料分开。引用某项工作不表示其作者参与、授权或认可本项目。

## 随仓库分发

**Three.js r170（npm 0.170.0）** · [three.js authors](https://github.com/mrdoob/three.js/tree/r170) · Copyright © 2010–2024 three.js authors

- [public/three.mjs](public/three.mjs) 是 [three@0.170.0 的 three.module.min.js](https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js)，只改了文件名。保留 [MIT 许可原文](THREE-LICENSE.txt)，不适用本项目的非商业限制。
- 模块 SHA-256：`08fd7545d13d2c7fb65ab691530a802dafefd638596501854f267d0fb13c39e7`。

**双色球历史记录** · [data/ssq-2026.txt](data/ssq-2026.txt)

- 固定样本为 **2026001–2026144**，从 2026-01-01 到 2026-12-15。按时间从早到晚排列，记录之间以空白分隔；每条 14 位，按两位一组拆成升序六红和一蓝。这里不是原始摇出顺序。
- 发布核对：对照[广西福彩往期公告](https://www.gxcaipiao.com.cn/notice/list/ssq/1.html)分页逐期检查 144 条，另对照[上海福彩往期列表](https://www.swlc.net.cn/lottery/ssq.html?limit=100&view=previous)当时显示的最近 100 条。分页会随新公告变动，可按期号查阅，例如[广西福彩 2026144 期](https://www.gxcaipiao.com.cn/notice/detail/ssq/2026144.html)。
- 文件 SHA-256：`cb0bfe60d0ddb3a267e26fd14d338e576030ac88acce0e36a5e2983423acfedf`。服务启动时校验文件字节。数据只含公开结果数字，不含公告原文、网页素材、真实用户记录或其他年度的数据包。

**最近五轮的固定比对档** · [2024–2026 本地公开记录](public/data/history-draws-2024-2026.json)

- 公开开奖事实，共 446 期；2024、2025 各 151 期，2026 收录 144 期，日期 2024-01-02 至 2026-12-15。主来源是广西福彩档案，期号、日期与号码均检验；与项目既有记录以及可核对的上海福彩等来源对照。详细来源与规则入口见 JSON 的 sources。
- 只包含期号、日期、六红一蓝和必要的来源说明，无网页、图片、天气或私人账号数据。只用于事后比较基础奖级，不含任何附加活动、奖金或新预测，也未并入概率诊断数据。

## 可选的联网来源

- **天气**：[Open-Meteo](https://open-meteo.com/) 的 [Forecast API](https://open-meteo.com/en/docs)，数据采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，免费接口另受[服务使用条款](https://open-meteo.com/en/terms)约束。仅在切入联网模式时，读取固定北京坐标 39.90°N、116.40°E、参考海拔 40 米的室外相对湿度和地面气压。展示时刻转为简短格式；两项数值用于估算空气密度。无附带天气数据集，也不将其当作室内实测或模型输入。
- **公告**：与静态历史核对分开。前瞻实验在联网且用户主动核验后，按期读取广西福彩公告和上海福彩列表。两地期号、日期及六红一蓝完全一致才接受；不会自动上传本地数据或轮询公告。

## 设计参考与作者

| 项目及公开署名 | 借鉴或调研的内容 | 实现边界 |
| --- | --- | --- |
| [一刻开奖](https://github.com/1eakkkk/lottery-machine) · [1eakkkk](https://github.com/1eakkkk) | 透明球舱、球体接触与出球路径如何展示 | 熔镜的碰撞求解写在 [physics.mjs](server/physics.mjs)，不包含该项目的 Rapier 实现、整机模型或素材。 |
| [LottoLab](https://github.com/LeilaoMi/LottoLab) · [LeilaoMi](https://github.com/LeilaoMi) | 把历史回测与逐期复盘并列，避免只挑成功案例 | 本项目的评分与权重规则见 [audit.mjs](server/audit.mjs)，没有引入其服务或历史数据库。 |
| [韩国 Lotto 6/45 分析](https://github.com/jyseok0311/lotto-645-analysis) · [jyseok0311](https://github.com/jyseok0311) | 调研不同设备假设如何影响模拟解释 | 未把韩国机型参数、开奖结果或推荐规则移植到双色球。 |
| [Lotto Simulator · Mathematics & Technology](https://lottosimulator.app/math-tech/) | 调研概率方法和物理演示如何分开解释 | 按网站项目名引用，未核实个人作者。未纳入其程序、界面素材或数据。 |

以上社区项目不是运行时依赖。发布仓库由 [polluxjoel](https://github.com/polluxjoel) 维护。

## 理论来源与改写范围

- **硬球动力学**：采用经典牛顿运动学、法向冲量与恢复系数，以及近似气流和阻力场。球舱及导轨均为演示设计，并非官方设备工程图或数字孪生。
- **贝叶斯收缩**：逐球使用以均匀入选率为中心的伪计数，近似 Beta–Bernoulli 的边际后验均值；不把它当作完整的无放回联合分布。
- **在线专家加权**：参考 Yoav Freund 与 Robert E. Schapire 的[在线学习与指数权重方法](https://www.sciencedirect.com/science/article/pii/S002200009791504X)。本项目的 Brier 损失、学习率及基准权重下限是本地实验设定。
- **JEPA**：参考 Mahmoud Assran、Quentin Duval、Ishan Misra、Piotr Bojanowski、Pascal Vincent、Michael Rabbat、Yann LeCun 和 Nicolas Ballas 的 [I-JEPA 论文](https://arxiv.org/abs/2301.08243)。只借鉴在表征空间预测目标的思路；上下文、目标和读出层均针对这里的时间序列另行设计。
- **缠论分型**：参考“缠中说禅”提出的顶底分型概念，仅以红球和值的三点局部峰谷作方向对照；没有实现完整笔、线段或中枢体系。
- **概率评分**：Glenn W. Brier 的[概率预报评分](https://journals.ametsoc.org/view/journals/mwre/78/1/1520-0493_1950_078_0001_vofeit_2_0_co_2.xml)。红蓝分组等权是本项目的综合口径。
- **序贯证据**：参见 Aaditya Ramdas、Peter Grünwald、Vladimir Vovk 和 Glenn Shafer 的[随时有效推断综述](https://arxiv.org/abs/2210.01948)。本项目仅对事先固定、连续记录、按时封存并核验的比较计算证据；因子与假设详见[使用说明](使用说明.md)。

项目原创部分适用 [PolyForm Noncommercial 1.0.0](LICENSE.md)；此声明不改变任何第三方组件、服务、资料或数据的原有权利或条款。
