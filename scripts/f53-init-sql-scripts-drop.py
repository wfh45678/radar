"""R3: radar-init.sql 规则 SCRIPTS 列退役（一次性脚本）。
- engine_rule DDL 删 SCRIPTS 列
- 位置式 INSERT 移除 scripts 值（第 6 列，引号感知解析）
- 种子 SCRIPTS 字符串（class StrategyCheckScript...）从文件整体消失
"""
import io
import re

path = 'sql/radar-init.sql'
s = io.open(path, encoding='utf-8', newline='').read().replace('\r\n', '\n')

# ===== 1. DDL 删 SCRIPTS 列 =====
ddl_old = "  `SCRIPTS` varchar(2048) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '检查脚本',\n"
if ddl_old not in s:
    # 编码形态兜底（COMMENT 乱码形态）：按列名锚定整行删
    ddl_old = None
    for line in s.splitlines(keepends=True):
        if '`SCRIPTS`' in line and 'engine_rule' not in line:
            ddl_old = line
            break
    assert ddl_old, 'SCRIPTS DDL line not found'
s = s.replace(ddl_old, '')

# ===== 2. 位置式 INSERT 移除 scripts 字段（第 6 列，0-based 5）=====
m = re.search(r'INSERT INTO `engine_rule` VALUES (.*?);\n', s, re.S)
assert m, 'engine_rule insert not found'


def split_tuple(body):
    fields, buf, i = [], [], 0
    in_str = False
    while i < len(body):
        c = body[i]
        if in_str:
            buf.append(c)
            if c == '\\' and i + 1 < len(body):
                buf.append(body[i + 1])
                i += 2
                continue
            if c == "'":
                if i + 1 < len(body) and body[i + 1] == "'":
                    buf.append("'")
                    i += 2
                    continue
                in_str = False
            i += 1
            continue
        if c == "'":
            in_str = True
            buf.append(c)
        elif c == ',':
            fields.append(''.join(buf))
            buf = []
        else:
            buf.append(c)
        i += 1
    fields.append(''.join(buf))
    return fields


def rewrite_match(mm):
    body = mm.group(1)
    tuples = re.findall(r'\((?:[^()\']|\'(?:[^\']|\\\.|\'\')*\')*\)(?=,?\(|;)', body + ';')
    new_tuples = []
    for t in tuples:
        fields = split_tuple(t)
        if len(fields) != 16:
            raise SystemExit('tuple field count %d (期望 16): %s' % (len(fields), t[:80]))
        # 列序(16): ID, SCENARIO_ID, STRATEGY_ID, NAME, LABEL, [SCRIPTS], INIT_SCORE, BASE_NUM,
        # OPERATOR, FEATURE_NAME, RATE, MAX, STATUS, RULE_DEFINITION, CREATE_TIME, UPDATE_TIME
        # 删除 0-based 第 5 个字段（scripts），DDL 同步删列后变 15 列
        del fields[5]
        new_tuples.append('(' + ','.join(fields) + ')')
    return 'INSERT INTO `engine_rule` VALUES ' + ','.join(new_tuples) + ';\n'


s = re.sub(r'INSERT INTO `engine_rule` VALUES (.*?);\n', rewrite_match, s, flags=re.S)

io.open(path, 'w', encoding='utf-8', newline='\n').write(s)
print('SCRIPTS 残留:', s.count('StrategyCheckScript'), '| engine_rule INSERT 已迁移')
