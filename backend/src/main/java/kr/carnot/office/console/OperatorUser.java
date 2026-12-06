package kr.carnot.office.console;

import java.io.Serializable;

/** 운영자 콘솔에 로그인한 Carnot 운영자. 세션에 저장돼요 (고객사 사용자와 따로예요). */
public record OperatorUser(long id, String login, String name) implements Serializable {}
